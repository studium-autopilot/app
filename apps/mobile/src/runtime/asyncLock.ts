/** A lock one async action holds while it runs: a second tap before the first answered is refused, not sent twice. */
export interface AsyncLock {
  held: boolean;
}

export type Guarded<T> = { ran: true; value: T } | { ran: false };

export function asyncLock(): AsyncLock {
  return { held: false };
}

/**
 * Runs `task` unless the lock is held; the lock is released however the task ends, so an error never leaves a button busy for good.
 * The task's own error still reaches the caller.
 */
export async function runLocked<T>(lock: AsyncLock, task: () => Promise<T>, onEnd?: () => void): Promise<Guarded<T>> {
  if (lock.held) return { ran: false };
  lock.held = true;
  try {
    return { ran: true, value: await task() };
  } finally {
    lock.held = false;
    onEnd?.();
  }
}
