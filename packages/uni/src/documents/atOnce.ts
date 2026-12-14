/**
 * Runs up to `width` pieces of work at once, each taken from `take` the moment a place is free, so work a finished piece reveals
 * (the folders a listing found) is taken as soon as it exists. When `take` has nothing while work still runs, it is asked again
 * after the next piece ends. The first stop a piece returns ends the taking; the pieces running finish, and it is returned. A
 * piece that throws ends the taking too, and its error is thrown once every running piece has settled, so none runs on unseen.
 */
export async function atOnce<T, S>(width: number, take: () => T | null, work: (item: T) => Promise<S | null>): Promise<S | null> {
  const running = new Set<Promise<void>>();
  const end: { stop: S | null; failure: { error: unknown } | null } = { stop: null, failure: null };
  for (;;) {
    while (end.stop === null && end.failure === null && running.size < Math.max(1, width)) {
      const item = take();
      if (item === null) break;
      const piece: Promise<void> = work(item)
        .then(
          (result) => {
            end.stop ??= result;
          },
          (error: unknown) => {
            end.failure ??= { error };
          },
        )
        .finally(() => running.delete(piece));
      running.add(piece);
    }
    if (running.size === 0) break;
    await Promise.race(running);
  }
  if (end.failure) throw end.failure.error;
  return end.stop;
}
