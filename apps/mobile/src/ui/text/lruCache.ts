/**
 * A cache of at most `limit` entries that drops the least recently used first: a Map keeps its keys in insertion order, so a hit
 * moves its key to the end and the first key is the oldest.
 */
export function lruCache<V>(limit: number): {
  get: (key: string, make: (key: string) => V) => V;
  readonly size: number;
} {
  const entries = new Map<string, V>();
  return {
    get(key, make) {
      if (entries.has(key)) {
        const hit = entries.get(key) as V;
        entries.delete(key);
        entries.set(key, hit);
        return hit;
      }
      const made = make(key);
      entries.set(key, made);
      if (entries.size > limit) entries.delete(entries.keys().next().value as string);
      return made;
    },
    get size() {
      return entries.size;
    },
  };
}
