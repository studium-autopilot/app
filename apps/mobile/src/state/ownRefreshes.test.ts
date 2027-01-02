import { describe, expect, it } from "vitest";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore } from "./appStore";
import type { RefreshRun } from "./connections";
import type { Runtime } from "../services/runtime";
import { dataAge } from "../screens/today/dataState";
import { ownRefreshDueAt, ownRefreshes } from "./ownRefreshes";
import { until } from "./testing/until";

const MINUTE = 60_000;
const run = (startedAt: number, more: Partial<RefreshRun> = {}): RefreshRun => ({
  kind: "auto",
  startedAt,
  ms: 100,
  problem: null,
  expired: false,
  downloads: 0,
  unknownItems: 0,
  failure: null,
  ...more,
});
const lost = (startedAt: number) => run(startedAt, { problem: "offline", unreached: true });
const closed = (startedAt: number) => run(startedAt, { problem: "vpn-required", unreached: true, ms: 15_000 });

describe("when a refresh of the app's own is due", () => {
  it("is 15 minutes after one that reached ILIAS or Alma, whatever else it said", () => {
    // The last two read pages before the connection broke, with no new file and no feed.
    for (const last of [
      run(0),
      run(0, { problem: "server" }),
      run(0, { problem: "offline" }),
      run(0, { problem: "vpn-required" }),
    ])
      for (const returning of [true, false]) expect(ownRefreshDueAt(0, [last], returning)).toBe(15 * MINUTE);
  });

  it("is ever later while the app stays open without a connection, never over 15 minutes", () => {
    const waits = [1, 2, 3, 4, 5, 9].map((failures) =>
      ownRefreshDueAt(0, [...Array.from({ length: failures }, (_, i) => lost(-i * MINUTE)), run(-MINUTE * 99)], false),
    );
    expect(waits).toEqual([1, 2, 4, 8, 15, 15].map((minutes) => minutes * MINUTE));
  });

  it("is 20 seconds after the end of one that found no way when the student comes back, later each time, at most 2 minutes", () => {
    const waits = [1, 2, 3, 4, 9].map((failures) =>
      ownRefreshDueAt(
        0,
        Array.from({ length: failures }, (_, i) => closed(-i * MINUTE)),
        true,
      ),
    );
    expect(waits).toEqual([20, 40, 80, 120, 120].map((seconds) => 15_000 + seconds * 1_000));
  });

  it("waits the 15 minutes in an open app when ILIAS and Alma don't answer, or every open app would ask them again at once", () => {
    expect(ownRefreshDueAt(0, [closed(0)], false)).toBe(15 * MINUTE);
  });

  it("is 15 minutes after a refresh that threw, which logged nothing", () => {
    expect(ownRefreshDueAt(MINUTE, [lost(0)], true)).toBe(16 * MINUTE);
  });
});

it("hides the old date from a return's first page on, also after a failed refresh of the open app's own (bug: it flashed)", async () => {
  const env = createTestEnvironment();
  const now = Date.UTC(2026, 10, 9, 9, 0);
  const store = createAppStore({ ...env.deps({ now: () => now }), autoRefresh: false });
  await store.ready;
  const { connections } = store.getSnapshot();
  await store.close();
  const failed = { ...connections.refresh, problem: "offline" as const, silent: true };
  const age = (refresh: typeof failed) =>
    dataAge({ ...connections, central: { ...connections.central, checkedAt: 0 }, refresh }, now, "2026-11-09");
  expect(age(failed)).not.toBeNull();
  // Only what `expect` reads: a student set up, whose last refresh is long ago.
  const r = {
    user: { onboarded: true },
    device: { lastRefreshAt: 0, unfinishedRefreshes: 0, refreshRuns: [] },
    uni: { refresh: failed },
  } as unknown as Runtime;
  const nothing = async () => undefined;
  const deps = { ...env.deps({ now: () => now }), inForeground: () => true, autoRefresh: true };
  ownRefreshes(
    deps,
    async () => r,
    async () => "done",
    nothing,
    () => false,
  ).expect(r);
  expect(age(r.uni.refresh as typeof failed)).toBeNull();
});

it("tries again on a return soon after a refresh without a connection, on a clock that runs", async () => {
  const env = createTestEnvironment();
  let now = Date.UTC(2026, 10, 9, 9, 0);
  // Every reading is a little later than the one before, as on a device: the refresh's own start is read once.
  const clock = { now: () => now++ };
  const setUp = createAppStore({ ...env.deps(clock), autoRefresh: false });
  await setUp.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await setUp.close();
  await env.secrets.set("uni.username", "student");
  await env.secrets.set("uni.password", "geheim");
  now += 60 * MINUTE;
  const store = createAppStore({ ...env.deps(clock), autoRefresh: true });
  const refresh = () => store.getSnapshot().connections.refresh;
  const ended = (runs: number) => until(() => expect([refresh().runs, refresh().running]).toEqual([runs, false]));
  await store.ready;
  await ended(1);
  expect(refresh().problem).toBe("offline");
  now += MINUTE;
  await store.foreground();
  await ended(2);
  await store.close();
});
