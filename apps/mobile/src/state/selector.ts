/**
 * Slice-level subscription on top of `useSyncExternalStore`, so frequent `Runtime.changed()` ticks (such as download progress
 * in `services/refreshStatus.ts`) re-render only components whose selected slice actually changed.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

export type Equality<T> = (a: T, b: T) => boolean;

/** Shallow equality for plain objects and arrays returned by multi-slice selectors. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) return false;
  }
  return true;
}

export interface SnapshotSource<S> {
  getSnapshot(): S;
  subscribe(listener: () => void): () => void;
}

export type CommittedSelection<T> = { hasValue: false } | { hasValue: true; value: T };

/**
 * Memoised snapshot reader for a single `(selector, isEqual)` pair, matching React's `useSyncExternalStoreWithSelector`:
 * returns the previously committed or memoised reference whenever `isEqual` holds, while keeping each render's selector
 * isolated so a discarded concurrent render can never corrupt the committed subscription.
 */
export function createSelectorReader<S, T>(
  getSnapshot: () => S,
  selector: (snapshot: S) => T,
  isEqual: Equality<NoInfer<T>>,
  readCommitted: () => CommittedSelection<T> = () => ({ hasValue: false }),
): () => T {
  let cache: { snapshot: S; value: T } | null = null;
  return () => {
    const nextSnapshot = getSnapshot();
    if (cache !== null && Object.is(cache.snapshot, nextSnapshot)) {
      return cache.value;
    }
    const nextValue = selector(nextSnapshot);
    if (cache !== null) {
      const value = isEqual(cache.value, nextValue) ? cache.value : nextValue;
      cache = { snapshot: nextSnapshot, value };
      return value;
    }
    const committed = readCommitted();
    const value = committed.hasValue && isEqual(committed.value, nextValue) ? committed.value : nextValue;
    cache = { snapshot: nextSnapshot, value };
    return value;
  };
}

export function useSelectedSnapshot<S, T>(
  source: SnapshotSource<S>,
  selector: (snapshot: S) => T,
  isEqual: Equality<T> = Object.is,
): T {
  const committed = useRef<CommittedSelection<T>>({ hasValue: false });
  const getSelection = useMemo(
    () =>
      createSelectorReader(
        () => source.getSnapshot(),
        selector,
        isEqual,
        () => committed.current,
      ),
    [source, selector, isEqual],
  );
  const value = useSyncExternalStore(source.subscribe, getSelection, getSelection);
  useEffect(() => {
    committed.current = { hasValue: true, value };
  }, [value]);
  return value;
}
