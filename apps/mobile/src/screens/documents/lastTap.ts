/** After this the student has gone on to something else: the file says it is there instead of covering what they look at now. */
const OPENS_WITHIN_MS = 10_000;

/**
 * The taps on files that still load, on whichever screen: only the file tapped last opens on its own. A second tap on one that
 * loads asks for nothing new, it only makes it the last one again.
 */
export function lastTap(now: () => number) {
  const loading = new Set<string>();
  let last: { id: string; at: number } | null = null;
  return {
    /** Whether the tap has a file to load. */
    tapped(id: string): boolean {
      last = { id, at: now() };
      if (loading.has(id)) return false;
      loading.add(id);
      return true;
    },
    /** Its load ended: whether the file opens on its own. */
    ended(id: string): boolean {
      loading.delete(id);
      return last?.id === id && now() - last.at <= OPENS_WITHIN_MS;
    },
    /** A file that is there was tapped: what still loads doesn't open over it. */
    opened(): void {
      last = null;
    },
  };
}
