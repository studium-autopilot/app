import { describe, expect, it, vi } from "vitest";
import { bundledCatalog, publishedCalendar, type Clock } from "@studium-autopilot/core";
import { openRuntime } from "../services/openRuntime";
import { showProgress, step } from "../services/refreshStatus";
import { createSnapshotBuilder } from "../services/snapshot";
import { createTestEnvironment } from "../services/testing/nodeDeps";

const hookHarness = vi.hoisted(() => {
  type MemSlot = { deps: readonly unknown[]; value: unknown };
  type EffectSlot = { deps: readonly unknown[]; fn: () => void };
  let refSlot: { current: unknown } | null = null;
  let memoSlot: MemSlot | null = null;
  let pendingMemo: MemSlot | null = null;
  let effectSlot: EffectSlot | null = null;
  let pendingEffect: EffectSlot | null = null;
  let committedSub: {
    subscribe: (l: () => void) => () => void;
    getSnapshot: () => unknown;
    value: unknown;
    unsub: () => void;
  } | null = null;
  let pendingSub: { subscribe: (l: () => void) => () => void; getSnapshot: () => unknown; value: unknown } | null =
    null;
  let rerenderCount = 0;

  const sameDeps = (a: readonly unknown[], b: readonly unknown[]) =>
    a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

  return {
    reset() {
      committedSub?.unsub();
      refSlot = null;
      memoSlot = null;
      pendingMemo = null;
      effectSlot = null;
      pendingEffect = null;
      committedSub = null;
      pendingSub = null;
      rerenderCount = 0;
    },
    get rerenders() {
      return rerenderCount;
    },
    useRef<T>(initial: T): { current: T } {
      if (refSlot === null) refSlot = { current: initial };
      return refSlot as { current: T };
    },
    useMemo<T>(factory: () => T, deps: readonly unknown[]): T {
      if (memoSlot !== null && sameDeps(memoSlot.deps, deps)) {
        pendingMemo = memoSlot;
        return memoSlot.value as T;
      }
      const value = factory();
      pendingMemo = { deps, value };
      return value;
    },
    useEffect(fn: () => void, deps: readonly unknown[]): void {
      if (effectSlot !== null && sameDeps(effectSlot.deps, deps)) {
        pendingEffect = null;
        return;
      }
      pendingEffect = { deps, fn };
    },
    useSyncExternalStore<T>(subscribe: (l: () => void) => () => void, getSnapshot: () => T): T {
      const value = getSnapshot();
      pendingSub = { subscribe, getSnapshot, value };
      return value;
    },
    commit(): void {
      memoSlot = pendingMemo;
      if (pendingSub !== null) {
        const next = pendingSub;
        if (committedSub === null || committedSub.subscribe !== next.subscribe) {
          committedSub?.unsub();
          const unsub = next.subscribe(() => {
            if (committedSub === null) return;
            const current = committedSub.getSnapshot();
            if (!Object.is(current, committedSub.value)) rerenderCount += 1;
          });
          committedSub = { ...next, unsub };
        } else {
          committedSub.getSnapshot = next.getSnapshot;
          committedSub.value = next.value;
        }
      }
      if (pendingEffect !== null) {
        effectSlot = pendingEffect;
        pendingEffect.fn();
      }
      pendingMemo = null;
      pendingEffect = null;
      pendingSub = null;
    },
    discard(): void {
      pendingMemo = null;
      pendingEffect = null;
      pendingSub = null;
    },
  };
});

vi.mock("react", () => ({
  useRef: hookHarness.useRef,
  useMemo: hookHarness.useMemo,
  useEffect: hookHarness.useEffect,
  useSyncExternalStore: hookHarness.useSyncExternalStore,
}));

import {
  createSelectorReader,
  shallowEqual,
  useSelectedSnapshot,
  type CommittedSelection,
  type SnapshotSource,
} from "./selector";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

describe("shallowEqual", () => {
  it("compares primitives, plain objects, and tuples shallowly", () => {
    const ref = { a: 1 };
    expect(shallowEqual(ref, ref)).toBe(true);
    expect(shallowEqual({ a: ref, b: 2 }, { a: ref, b: 2 })).toBe(true);
    expect(shallowEqual({ a: ref, b: 2 }, { a: { a: 1 }, b: 2 })).toBe(false);
    expect(shallowEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(shallowEqual([ref, "x"], [ref, "x"])).toBe(true);
    expect(shallowEqual([ref, "x"], [ref, "y"])).toBe(false);
    expect(shallowEqual(NaN, NaN)).toBe(true);
  });
});

describe("createSelectorReader", () => {
  it("keeps the previous reference across unrelated snapshot updates and inline selector recreation", () => {
    let snap = { a: { v: 1 }, b: { v: 10 }, c: 0 };
    let committed: CommittedSelection<{ a: { v: number }; b: { v: number } }> = { hasValue: false };
    const read = createSelectorReader(
      () => snap,
      (s) => ({ a: s.a, b: s.b }),
      shallowEqual,
      () => committed,
    );

    const first = read();
    committed = { hasValue: true, value: first };
    expect(first).toEqual({ a: { v: 1 }, b: { v: 10 } });

    // Unrelated slice `c` changes -> reference stays identical (useSyncExternalStore skips re-render).
    snap = { ...snap, c: 1 };
    expect(read()).toBe(first);

    // Inline selector recreated on re-render -> fresh reader still returns committed reference.
    const nextRead = createSelectorReader(
      () => snap,
      (s) => ({ a: s.a, b: s.b }),
      shallowEqual,
      () => committed,
    );
    expect(nextRead()).toBe(first);

    // Selected slice changes -> new reference returned.
    snap = { ...snap, a: { v: 2 } };
    const second = nextRead();
    expect(second).not.toBe(first);
    expect(second.a.v).toBe(2);
  });

  it("keeps unrelated AppSnapshot slices and connections.uniLogin/central stable across refresh progress ticks", async () => {
    const env = createTestEnvironment();
    const deps = env.deps(MONDAY);
    const published = publishedCalendar();
    const builder = createSnapshotBuilder(deps.clock, bundledCatalog(), published);
    let current = builder.snapshot(null);
    const rt = await openRuntime(deps, published, () => {
      current = builder.snapshot(rt);
    });
    try {
      current = builder.snapshot(rt);
      const readTodaySlices = createSelectorReader(
        () => current,
        (s) => ({
          study: s.study,
          timetable: s.timetable,
          documents: s.documents,
          uniLogin: s.connections.uniLogin,
          central: s.connections.central,
        }),
        shallowEqual,
      );
      const readRefresh = createSelectorReader(
        () => current,
        (s) => s.connections.refresh,
        Object.is,
      );

      const beforeSlices = readTodaySlices();
      const beforeRefresh = readRefresh();

      step(rt, "documents");
      showProgress(rt, { listed: 3, toList: 0, downloaded: 1, queued: 4 });
      showProgress(rt, { listed: 3, toList: 0, downloaded: 2, queued: 3 });
      // The count reaches the snapshot a few times a second (`refreshStatus.ts`).
      await vi.waitFor(() => expect(readRefresh().progress).not.toBeNull());

      expect(readRefresh()).not.toBe(beforeRefresh);
      expect(readRefresh().progress).toEqual({ listed: 3, toList: 0, downloaded: 2, queued: 3 });
      expect(readTodaySlices()).toBe(beforeSlices);
    } finally {
      await rt.docs.search.close();
      await rt.db.close();
    }
  });
});

describe("useSelectedSnapshot", () => {
  function makeSource<S>(initial: S) {
    let snap = initial;
    const listeners = new Set<() => void>();
    const source: SnapshotSource<S> = {
      getSnapshot: () => snap,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    return {
      source,
      publish(next: S) {
        snap = next;
        for (const listener of listeners) listener();
      },
    };
  }

  it("keeps the committed subscription intact when a render with a different selector is discarded", () => {
    hookHarness.reset();
    try {
      const store = makeSource({ x: 0, y: 0 });
      expect(useSelectedSnapshot(store.source, (s) => s.x)).toBe(0);
      hookHarness.commit();

      // A concurrent render switches to selector `y` (same value `0`) and is then discarded.
      expect(useSelectedSnapshot(store.source, (s) => s.y)).toBe(0);
      hookHarness.discard();

      // Store updates `x` while `y` stays `0`: the committed `x` subscription must still fire.
      store.publish({ x: 1, y: 0 });
      expect(hookHarness.rerenders).toBe(1);
      expect(useSelectedSnapshot(store.source, (s) => s.x)).toBe(1);
      hookHarness.commit();
    } finally {
      hookHarness.reset();
    }
  });

  it("preserves reference identity across recreated inline selectors and switches subscription on committed prop changes", () => {
    hookHarness.reset();
    try {
      const store = makeSource({ a: { v: 1 }, b: { v: 2 }, c: 0 });
      const first = useSelectedSnapshot(store.source, (s) => ({ a: s.a, b: s.b }), shallowEqual);
      hookHarness.commit();

      // Unrelated slice changes -> no re-render scheduled.
      store.publish({ ...store.source.getSnapshot(), c: 1 });
      expect(hookHarness.rerenders).toBe(0);

      // Re-render with a fresh inline selector -> committed reference is reused.
      const again = useSelectedSnapshot(store.source, (s) => ({ a: s.a, b: s.b }), shallowEqual);
      hookHarness.commit();
      expect(again).toBe(first);

      // Committed dynamic selector change watches the new slice.
      expect(useSelectedSnapshot(store.source, (s) => s.c)).toBe(1);
      hookHarness.commit();
      store.publish({ ...store.source.getSnapshot(), c: 2 });
      expect(hookHarness.rerenders).toBe(1);
    } finally {
      hookHarness.reset();
    }
  });
});
