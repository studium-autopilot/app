/**
 * Slice-level subscription on top of `useSyncExternalStore`, so frequent `Runtime.changed()` ticks (such as download progress
 * in `services/refreshStatus.ts`) re-render only components whose selected slice actually changed.
 */
import { useRef, useSyncExternalStore } from "react";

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

/**
 * Memoised snapshot reader for `useSyncExternalStore`: returns the previous selected reference whenever `isEqual` holds,
 * preventing both spurious re-renders on unrelated store updates and infinite loops with inline selector closures.
 */
export function createSelectorReader<S, T>(
  getSnapshot: () => S,
  readSelector: () => (snapshot: S) => T,
  readEqual: () => Equality<NoInfer<T>>,
): () => T {
  let cache: { snapshot: S; selector: (snapshot: S) => T; value: T } | null = null;
  return () => {
    const nextSnapshot = getSnapshot();
    const selector = readSelector();
    if (cache !== null && Object.is(cache.snapshot, nextSnapshot) && Object.is(cache.selector, selector)) {
      return cache.value;
    }
    const nextValue = selector(nextSnapshot);
    if (cache !== null && readEqual()(cache.value, nextValue)) {
      cache = { snapshot: nextSnapshot, selector, value: cache.value };
      return cache.value;
    }
    cache = { snapshot: nextSnapshot, selector, value: nextValue };
    return nextValue;
  };
}

export function useSelectedSnapshot<S, T>(source: SnapshotSource<S>, selector: (snapshot: S) => T, isEqual: Equality<T> = Object.is): T {
  const latest = useRef({ selector, isEqual });
  latest.current = { selector, isEqual };
  const reader = useRef<{ source: SnapshotSource<S>; read: () => T } | null>(null);
  if (reader.current === null || reader.current.source !== source) {
    reader.current = {
      source,
      read: createSelectorReader(
        () => source.getSnapshot(),
        () => latest.current.selector,
        () => latest.current.isEqual,
      ),
    };
  }
  return useSyncExternalStore(source.subscribe, reader.current.read);
}
