import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAsyncResourceCoordinator } from '../src/context/asyncStateCoordinator.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeHarness(emptyState = { items: [], count: 0 }, options = {}) {
  let state = emptyState;
  let busy = new Set();
  let loading = false;
  let error = '';

  const coordinator = createAsyncResourceCoordinator({
    emptyState,
    ...options,
    onStateChange: (next) => {
      state = next;
    },
    onBusyChange: (next) => {
      busy = next;
    },
    onLoadingChange: (next) => {
      loading = next;
    },
    onErrorChange: (next) => {
      error = next;
    },
  });

  return {
    coordinator,
    getState: () => state,
    getBusy: () => busy,
    isLoading: () => loading,
    getError: () => error,
  };
}

describe('Async Resource Coordinator — Concurrency & Session Isolation', () => {
  it('discards a slow initial GET that resolves after a fast mutation', async () => {
    const h = makeHarness();
    const slowGet = deferred();
    let aborted = false;

    const getPromise = h.coordinator.load(({ signal }) => {
      signal.addEventListener('abort', () => {
        aborted = true;
      });
      return slowGet.promise;
    });

    const mutPromise = h.coordinator.runMutation('prod-a', async () => ({
      items: ['prod-a'],
      count: 1,
    }));

    const mutRes = await mutPromise;
    assert.equal(mutRes.applied, true);
    assert.equal(h.getState().count, 1);
    assert.equal(aborted, true);

    // Delayed stale GET resolves with old empty state
    slowGet.resolve({ items: [], count: 0 });
    const getRes = await getPromise;
    assert.equal(getRes.stale, true);
    assert.equal(h.getState().count, 1);
  });

  it('serializes simultaneous mutations on different products so none are lost', async () => {
    const h = makeHarness();
    const events = [];
    const serverItems = [];

    const p1 = h.coordinator.runMutation('prod-a', async () => {
      events.push('start-a');
      await new Promise((r) => setTimeout(r, 40));
      serverItems.push('prod-a');
      events.push('end-a');
      return { items: [...serverItems], count: serverItems.length };
    });

    const p2 = h.coordinator.runMutation('prod-b', async () => {
      events.push('start-b');
      await new Promise((r) => setTimeout(r, 5));
      serverItems.push('prod-b');
      events.push('end-b');
      return { items: [...serverItems], count: serverItems.length };
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.applied, true);
    assert.equal(r2.applied, true);
    assert.deepEqual(events, ['start-a', 'end-a', 'start-b', 'end-b']);
    assert.deepEqual(h.getState(), { items: ['prod-a', 'prod-b'], count: 2 });
    assert.equal(h.getBusy().size, 0);
  });

  it('blocks same-tick double submission via synchronous lock', async () => {
    const h = makeHarness();
    const d = deferred();
    let apiCalls = 0;

    const first = h.coordinator.runMutation('prod-x', () => {
      apiCalls += 1;
      return d.promise;
    });
    const second = h.coordinator.runMutation('prod-x', () => {
      apiCalls += 1;
      return Promise.resolve({ items: ['prod-x'], count: 99 });
    });

    const secondRes = await second;
    assert.equal(secondRes.skipped, true);
    assert.equal(apiCalls, 1);
    assert.equal(h.coordinator.isBusy('prod-x'), true);

    d.resolve({ items: ['prod-x'], count: 1 });
    await first;
    assert.equal(h.coordinator.isBusy('prod-x'), false);
    assert.equal(h.getState().count, 1);
  });

  it('discards delayed previous-user responses on logout', async () => {
    const h = makeHarness();
    const userADeferred = deferred();

    const mutA = h.coordinator.runMutation('prod-a', () => userADeferred.promise);
    // User logs out mid-flight
    h.coordinator.resetSession();
    assert.deepEqual(h.getState(), { items: [], count: 0 });
    assert.equal(h.getBusy().size, 0);

    userADeferred.resolve({ items: ['secret-user-a-item'], count: 5 });
    const res = await mutA;
    assert.equal(res.stale, true);
    assert.deepEqual(h.getState(), { items: [], count: 0 });
  });

  it('prevents User A cleanup from clearing User B busy lock during account switch', async () => {
    const h = makeHarness();
    const userAReq = deferred();
    const userBReq = deferred();

    const mutA = h.coordinator.runMutation('shared-prod', () => userAReq.promise);

    // Account switches to User B mid-flight
    h.coordinator.resetSession();
    const mutB = h.coordinator.runMutation('shared-prod', () => userBReq.promise);
    assert.equal(h.coordinator.isBusy('shared-prod'), true);

    // User A resolves first while User B is STILL in flight
    userAReq.resolve({ items: ['user-a-data'], count: 3 });
    const resA = await mutA;
    assert.equal(resA.stale, true);
    assert.deepEqual(h.getState(), { items: [], count: 0 });
    // User B lock MUST remain intact!
    assert.equal(h.coordinator.isBusy('shared-prod'), true);
    assert.equal(h.getBusy().has('shared-prod'), true);

    // Now User B completes cleanly
    userBReq.resolve({ items: ['user-b-data'], count: 1 });
    const resB = await mutB;
    assert.equal(resB.applied, true);
    assert.deepEqual(h.getState(), { items: ['user-b-data'], count: 1 });
    assert.equal(h.coordinator.isBusy('shared-prod'), false);
  });

  it('releases lock cleanly and keeps queue alive after a failed mutation', async () => {
    const h = makeHarness();

    const failPromise = h.coordinator.runMutation('prod-err', async () => {
      throw new Error('Network failure');
    });
    const followUp = h.coordinator.runMutation('prod-ok', async () => ({
      items: ['prod-ok'],
      count: 1,
    }));

    await assert.rejects(() => failPromise, /Network failure/);
    const okRes = await followUp;
    assert.equal(okRes.applied, true);
    assert.equal(h.coordinator.isBusy('prod-err'), false);
    assert.equal(h.coordinator.isBusy('prod-ok'), false);
    assert.deepEqual(h.getState(), { items: ['prod-ok'], count: 1 });

    // Immediate retry on the failed key succeeds
    const retryRes = await h.coordinator.runMutation('prod-err', async () => ({
      items: ['prod-ok', 'prod-err'],
      count: 2,
    }));
    assert.equal(retryRes.applied, true);
    assert.equal(h.getState().count, 2);
  });

  it('ignores out-of-order overlapping GET requests', async () => {
    const h = makeHarness();
    const get1 = deferred();
    const get2 = deferred();

    const p1 = h.coordinator.load(() => get1.promise);
    const p2 = h.coordinator.load(() => get2.promise);

    get2.resolve({ items: ['fresh'], count: 2 });
    const r2 = await p2;
    assert.equal(r2.applied, true);
    assert.equal(h.getState().count, 2);

    get1.resolve({ items: ['stale'], count: 0 });
    const r1 = await p1;
    assert.equal(r1.stale, true);
    assert.equal(h.getState().count, 2);
  });
});

describe('Additional checkout preflight regressions', () => {
  it('discards a GET started during a mutation that resolves after the mutation commits', async () => {
    const h = makeHarness();
    const pendingMutation = deferred();
    const pendingGet = deferred();
    const mutation = h.coordinator.runMutation('prod-a', () => pendingMutation.promise);
    await Promise.resolve();
    const get = h.coordinator.load(() => pendingGet.promise);
    pendingMutation.resolve({ items: ['prod-a'], count: 1 });
    await mutation;
    pendingGet.resolve({ items: [], count: 0 });
    assert.equal((await get).stale, true);
    assert.equal(h.getState().count, 1);
    assert.equal(h.isLoading(), false);
  });

  it('blocks new item mutations while an exclusive clear is queued or active', async () => {
    const h = makeHarness(undefined, { exclusiveKey: 'clear' });
    const item = deferred();
    const clearing = deferred();
    const first = h.coordinator.runMutation('prod-a', () => item.promise);
    const clear = h.coordinator.runMutation('clear', () => clearing.promise);
    let called = false;
    const blocked = await h.coordinator.runMutation('prod-b', async () => {
      called = true;
      return { items: ['prod-b'], count: 1 };
    });
    assert.equal(blocked.skipped, true);
    assert.equal(called, false);
    item.resolve({ items: ['prod-a'], count: 1 });
    await first;
    clearing.resolve({ items: [], count: 0 });
    await clear;
    assert.equal(h.getBusy().size, 0);
    assert.equal(h.getState().count, 0);
    assert.equal((await h.coordinator.runMutation('prod-b', async () =>
      ({ items: ['prod-b'], count: 1 })
    )).applied, true);
  });

  it('suppresses delayed errors from a previous session', async () => {
    const h = makeHarness();
    const old = deferred();
    const mutation = h.coordinator.runMutation('prod-a', () => old.promise);
    await Promise.resolve();
    h.coordinator.resetSession();
    old.reject(new Error('Old session failed'));
    const result = await mutation;
    assert.equal(result.stale, true);
    assert.equal(h.getError(), '');
    assert.equal(h.getState().count, 0);
  });
});
