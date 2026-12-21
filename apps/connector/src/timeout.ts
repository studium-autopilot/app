/** A wait with an end: `promise`, or a rejection with `TIMEOUT` after `ms`. The promise itself goes on; only the wait ends. */
export const TIMEOUT = Symbol("timeout");

export async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => (timer = setTimeout(() => reject(TIMEOUT), ms))),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
