/** After this the student has gone on to something else: the file says it is there instead of covering what they look at now. */
const OPENS_WITHIN_MS = 10_000;

/**
 * The taps on files, on whichever screen: only the file tapped last opens on its own, however long it takes to load or to come
 * back from iCloud. A second tap on one that loads asks for nothing new, it only makes it the last one again.
 */
export function lastTap(now: () => number) {
  const loading = new Set<string>();
  let last: { id: string; at: number } | null = null;
  return {
    /** A tap on a file that isn't there: whether it has to be loaded. */
    loads(id: string): boolean {
      last = { id, at: now() };
      if (loading.has(id)) return false;
      loading.add(id);
      return true;
    },
    ended(id: string): void {
      loading.delete(id);
    },
    /** A tap on a file that is there: what still loads doesn't open over it. */
    tapped(id: string): void {
      last = { id, at: now() };
    },
    /** Asked right before it opens: whether the file still opens on its own. */
    opens(id: string): boolean {
      return last?.id === id && now() - last.at <= OPENS_WITHIN_MS;
    },
  };
}
