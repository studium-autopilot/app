/**
 * How long a device without a student waits for the other devices' data before it shows the first start: at launch, and after a
 * fresh install joined the relay from the welcome (`relayActions.ts`).
 */
export const FIRST_SYNC_WAIT_MS = 10_000;

/** Resolves when `work` does or after `ms`, whichever comes first; `work` goes on (the launch's wait for the first sync). */
export function within(work: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)));
  return Promise.race([work.then(() => undefined), timeout]).finally(() => clearTimeout(timer));
}
