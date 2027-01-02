import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildCheckoutFingerprint,
  clearCheckoutAttemptId,
  resolveCheckoutAttemptId,
} from '../src/utils/checkoutAttempt.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
    _dump: () => Object.fromEntries(map.entries()),
  };
}

const BASE_ITEMS = [
  { productId: 'prod-1', quantity: 2, unitPricePaise: 250000 },
  { productId: 'prod-2', quantity: 1, unitPricePaise: 120000 },
];

const BASE_ADDRESS = {
  fullName: 'Aarav Nair',
  phone: '9876543210',
  line1: '18 Harbor View Road',
  line2: 'Apt 302',
  city: 'Kochi',
  state: 'Kerala',
  postalCode: '682001',
};

describe('checkoutAttempt persistence & snapshot fingerprinting', () => {
  it('reuses the exact attempt ID across simulated page reload when user, cart, and address match', () => {
    const storage = createMemoryStorage();
    let seq = 0;
    const gen = () => `attempt-${++seq}`;

    const fp1 = buildCheckoutFingerprint(BASE_ITEMS, BASE_ADDRESS);
    const first = resolveCheckoutAttemptId({
      userId: 'user-a',
      fingerprint: fp1,
      storage,
      generateId: gen,
    });
    assert.equal(first.reused, false);
    assert.equal(first.attemptId, 'attempt-1');

    // Reordered cart items represent the exact same snapshot
    const fpReload = buildCheckoutFingerprint([...BASE_ITEMS].reverse(), {
      ...BASE_ADDRESS,
      line1: '  18 Harbor View Road  ',
    });
    const second = resolveCheckoutAttemptId({
      userId: 'user-a',
      fingerprint: fpReload,
      storage,
      generateId: gen,
    });
    assert.equal(second.reused, true);
    assert.equal(second.attemptId, 'attempt-1');
  });

  it('generates a fresh attempt ID when cart quantity, item, or price changes', () => {
    const storage = createMemoryStorage();
    let seq = 0;
    const gen = () => `attempt-${++seq}`;

    const first = resolveCheckoutAttemptId({
      userId: 'user-a',
      fingerprint: buildCheckoutFingerprint(BASE_ITEMS, BASE_ADDRESS),
      storage,
      generateId: gen,
    });

    const qtyChanged = resolveCheckoutAttemptId({
      userId: 'user-a',
      fingerprint: buildCheckoutFingerprint(
        [{ ...BASE_ITEMS[0], quantity: 3 }, BASE_ITEMS[1]],
        BASE_ADDRESS
      ),
      storage,
      generateId: gen,
    });
    assert.equal(qtyChanged.reused, false);
    assert.notEqual(qtyChanged.attemptId, first.attemptId);

    const priceChanged = resolveCheckoutAttemptId({
      userId: 'user-a',
      fingerprint: buildCheckoutFingerprint(
        [{ ...BASE_ITEMS[0], quantity: 3, unitPricePaise: 299900 }, BASE_ITEMS[1]],
        BASE_ADDRESS
      ),
      storage,
      generateId: gen,
    });
    assert.equal(priceChanged.reused, false);
    assert.notEqual(priceChanged.attemptId, qtyChanged.attemptId);
  });

  it('generates a fresh attempt ID when shipping address changes', () => {
    const storage = createMemoryStorage();
    let seq = 0;
    const gen = () => `attempt-${++seq}`;

    const first = resolveCheckoutAttemptId({
      userId: 'user-a',
      fingerprint: buildCheckoutFingerprint(BASE_ITEMS, BASE_ADDRESS),
      storage,
      generateId: gen,
    });

    const addrChanged = resolveCheckoutAttemptId({
      userId: 'user-a',
      fingerprint: buildCheckoutFingerprint(BASE_ITEMS, {
        ...BASE_ADDRESS,
        postalCode: '682002',
      }),
      storage,
      generateId: gen,
    });
    assert.equal(addrChanged.reused, false);
    assert.notEqual(addrChanged.attemptId, first.attemptId);
  });

  it('isolates attempt IDs per user and clears only the target user key', () => {
    const storage = createMemoryStorage();
    let seq = 0;
    const gen = () => `attempt-${++seq}`;
    const fp = buildCheckoutFingerprint(BASE_ITEMS, BASE_ADDRESS);

    const userA = resolveCheckoutAttemptId({ userId: 'user-a', fingerprint: fp, storage, generateId: gen });
    const userB = resolveCheckoutAttemptId({ userId: 'user-b', fingerprint: fp, storage, generateId: gen });
    assert.notEqual(userA.attemptId, userB.attemptId);

    clearCheckoutAttemptId('user-a', storage);
    assert.equal(storage.getItem('tide_checkout_attempt_user-a'), null);
    assert.ok(storage.getItem('tide_checkout_attempt_user-b'));
  });

  it('recovers cleanly from corrupt sessionStorage JSON without throwing', () => {
    const storage = createMemoryStorage();
    storage.setItem('tide_checkout_attempt_user-a', '{not-valid-json');

    const res = resolveCheckoutAttemptId({
      userId: 'user-a',
      fingerprint: buildCheckoutFingerprint(BASE_ITEMS, BASE_ADDRESS),
      storage,
      generateId: () => 'attempt-recovered',
    });
    assert.equal(res.reused, false);
    assert.equal(res.attemptId, 'attempt-recovered');
  });
});
