import { describe, expect, it } from "vitest";
import { bundledCatalog, publishedCalendar, type Clock } from "@studium-autopilot/core";
import { openRuntime } from "../services/openRuntime";
import { showProgress, step } from "../services/refreshStatus";
import { createSnapshotBuilder } from "../services/snapshot";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createSelectorReader, shallowEqual } from "./selector";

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
  it("keeps the previous reference across unrelated snapshot updates and inline selectors", () => {
    let snap = { a: { v: 1 }, b: { v: 10 }, c: 0 };
    let selector = (s: typeof snap) => ({ a: s.a, b: s.b });
    const read = createSelectorReader(
      () => snap,
      () => selector,
      () => shallowEqual,
    );

    const first = read();
    expect(first).toEqual({ a: { v: 1 }, b: { v: 10 } });
    // Unrelated slice `c` changes -> reference stays identical (useSyncExternalStore skips re-render).
    snap = { ...snap, c: 1 };
    expect(read()).toBe(first);

    // Inline selector recreated on re-render -> reference still stays identical.
    selector = (s: typeof snap) => ({ a: s.a, b: s.b });
    expect(read()).toBe(first);

    // Selected slice changes -> new reference returned.
    snap = { ...snap, a: { v: 2 } };
    const second = read();
    expect(second).not.toBe(first);
    expect(second.a.v).toBe(2);
  });

  it("re-evaluates when a dynamic selector captures a new prop", () => {
    const snap = { items: { x: "first", y: "second" } as Record<string, string> };
    let id = "x";
    let selector = (s: typeof snap) => s.items[id];
    const read = createSelectorReader(
      () => snap,
      () => selector,
      () => Object.is,
    );

    expect(read()).toBe("first");
    id = "y";
    selector = (s: typeof snap) => s.items[id];
    expect(read()).toBe("second");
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
        () => (s) => ({
          study: s.study,
          timetable: s.timetable,
          documents: s.documents,
          uniLogin: s.connections.uniLogin,
          central: s.connections.central,
        }),
        () => shallowEqual,
      );
      const readRefresh = createSelectorReader(
        () => current,
        () => (s) => s.connections.refresh,
        () => Object.is,
      );

      const beforeSlices = readTodaySlices();
      const beforeRefresh = readRefresh();

      step(rt, "documents");
      showProgress(rt, { listed: 3, toList: 0, downloaded: 1, queued: 4 });
      showProgress(rt, { listed: 3, toList: 0, downloaded: 2, queued: 3 });

      expect(readRefresh()).not.toBe(beforeRefresh);
      expect(readRefresh().progress).toEqual({ listed: 3, toList: 0, downloaded: 2, queued: 3 });
      expect(readTodaySlices()).toBe(beforeSlices);
    } finally {
      await rt.search.close();
      await rt.db.close();
    }
  });
});
