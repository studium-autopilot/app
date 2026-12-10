/**
 * Memoisation on argument identity. The runtime replaces a field whenever it changes, so "same arguments" means "nothing this
 * part depends on changed", and the snapshot keeps the very same objects (`useSyncExternalStore` compares by identity).
 */
export function memo<A extends readonly unknown[], R>(compute: (...args: A) => R): (...args: A) => R {
  let lastArgs: A | null = null;
  let last: R;
  return (...args: A): R => {
    const previous = lastArgs;
    if (previous && previous.length === args.length && args.every((arg, i) => Object.is(arg, previous[i]))) return last;
    last = compute(...args);
    lastArgs = args;
    return last;
  };
}
