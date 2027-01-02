/**
 * Framework-agnostic concurrency coordinator for user-scoped async resources
 * (CartContext, WishlistContext).
 *
 * Guarantees:
 * 1. Epoch isolation — logout or account switch bumps epoch, aborts active GETs,
 *    resets locks, clears queued work, and discards every delayed previous-session response.
 * 2. Serialized FIFO mutation queue — simultaneous mutations on different products
 *    execute in deterministic order so an earlier slower response can never overwrite
 *    a newer state or drop concurrent additions.
 * 3. GET vs mutation ordering — starting a mutation aborts any in-flight GET and bumps
 *    the mutation version counter so stale GET responses never revert fresh counts.
 * 4. Synchronous submission locks — per-key locks live in a plain Set updated
 *    synchronously before any `await`, blocking same-tick double submissions even
 *    before React re-renders. Cleanup is strictly epoch-scoped in `finally`.
 */
export function createAsyncResourceCoordinator({
  emptyState,
  onStateChange,
  onBusyChange,
  onLoadingChange,
  onErrorChange,
  exclusiveKey = null,
}) {
  let epoch = 0;
  let mutationVersion = 0;
  let getSeq = 0;
  let latestAppliedGetSeq = 0;
  let activeGetController = null;
  let mutationQueue = Promise.resolve();
  let busyKeys = new Set();

  const emitBusy = (targetEpoch) => {
    if (targetEpoch !== epoch) return;
    onBusyChange?.(new Set(busyKeys));
  };

  const resetSession = (nextEmptyState = emptyState) => {
    epoch += 1;
    mutationVersion = 0;
    getSeq = 0;
    latestAppliedGetSeq = 0;

    if (activeGetController) {
      activeGetController.abort();
      activeGetController = null;
    }

    busyKeys = new Set();
    mutationQueue = Promise.resolve();

    onStateChange?.(nextEmptyState);
    onBusyChange?.(new Set());
    onLoadingChange?.(false);
    onErrorChange?.('');
  };

  const load = async (fetcher) => {
    const requestEpoch = epoch;
    const requestVersion = mutationVersion;
    const requestGetSeq = ++getSeq;

    if (activeGetController) {
      activeGetController.abort();
    }
    const controller = new AbortController();
    activeGetController = controller;

    onLoadingChange?.(true);
    onErrorChange?.('');

    try {
      const data = await fetcher({ signal: controller.signal });

      // Discard if session changed, a newer GET ran, OR any mutation started meanwhile
      if (
        requestEpoch !== epoch ||
        controller.signal.aborted ||
        requestVersion !== mutationVersion ||
        requestGetSeq < latestAppliedGetSeq
      ) {
        return { applied: false, stale: true, data: null };
      }

      latestAppliedGetSeq = requestGetSeq;
      onStateChange?.(data ?? emptyState);
      return { applied: true, stale: false, data: data ?? emptyState };
    } catch (err) {
      if (
        err?.code === 'ABORTED' ||
        err?.name === 'AbortError' ||
        requestEpoch !== epoch ||
        controller.signal.aborted ||
        requestVersion !== mutationVersion
      ) {
        return { applied: false, stale: true, data: null };
      }
      onErrorChange?.(err?.message || 'Unable to load data.');
      throw err;
    } finally {
      if (activeGetController === controller) {
        activeGetController = null;
      }
      if (requestEpoch === epoch && !controller.signal.aborted) {
        onLoadingChange?.(false);
      }
    }
  };

  /**
   * Executes a mutation under a synchronous lock key inside a serialized FIFO queue.
   * Returns `{ skipped: true }` when locked, `{ stale: true }` if session changed mid-flight,
   * or `{ applied: true, data }` when committed.
   */
  const runMutation = (lockKey, mutator) => {
    if (busyKeys.has(lockKey) || (exclusiveKey !== null && busyKeys.has(exclusiveKey))) {
      return Promise.resolve({ applied: false, skipped: true, stale: false, data: null });
    }

    const requestEpoch = epoch;
    // Acquire synchronous lock immediately BEFORE yielding/awaiting
    busyKeys.add(lockKey);
    emitBusy(requestEpoch);

    // Bump mutationVersion & abort any in-flight GET so stale GET responses cannot overwrite
    mutationVersion += 1;
    if (activeGetController) {
      activeGetController.abort();
      activeGetController = null;
      onLoadingChange?.(false);
    }

    const run = async () => {
      if (requestEpoch !== epoch) {
        return { applied: false, skipped: false, stale: true, data: null };
      }

      try {
        const data = await mutator();
        if (requestEpoch !== epoch) {
          return { applied: false, skipped: false, stale: true, data: null };
        }
        // A GET can start while this mutation is running. Its snapshot may
        // predate the mutation even if its response arrives after this commit.
        mutationVersion += 1;
        if (activeGetController) {
          activeGetController.abort();
          activeGetController = null;
          onLoadingChange?.(false);
        }
        onErrorChange?.('');
        onStateChange?.(data ?? emptyState);
        return { applied: true, skipped: false, stale: false, data: data ?? emptyState };
      } catch (err) {
        if (requestEpoch !== epoch) {
          return { applied: false, skipped: false, stale: true, data: null };
        }
        throw err;
      } finally {
        // Strictly release lock ONLY inside the owning epoch so stale cleanups
        // from a previous user can never unlock the new user's in-flight action.
        if (requestEpoch === epoch) {
          busyKeys.delete(lockKey);
          emitBusy(requestEpoch);
        }
      }
    };

    const taskPromise = mutationQueue.then(run, run);
    // Keep queue alive even when an individual mutation rejects
    mutationQueue = taskPromise.catch(() => {});
    return taskPromise;
  };

  return {
    resetSession,
    load,
    runMutation,
    isBusy: (key) => busyKeys.has(key),
    getEpoch: () => epoch,
  };
}
