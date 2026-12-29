/**
 * One sync at a time across every backend: two syncs at once would write the same marks and device id. So a sync through one
 * backend waits while another's runs: every backend call must end within a bounded time (`SyncBackend`), or a relay request that
 * hangs would hold every iCloud sync back with it. The relay backend puts a time limit on each of its requests (listing, read,
 * write) and answers one that runs out as `unavailable`, `pending` or `failed` (`services/relay/relayBackend.ts`).
 */
export interface SyncLock {
  hold<T>(work: () => Promise<T>): Promise<T>;
}

export function syncLock(): SyncLock {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    hold(work) {
      const result = tail.then(work);
      tail = result.catch(() => undefined);
      return result;
    },
  };
}
