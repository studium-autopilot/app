import { describe, expect, it } from "vitest";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore } from "./appStore";
import type { RefreshRun } from "./connections";
import { ownRefreshDueAt } from "./ownRefreshes";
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
const lost = (startedAt: number) => run(startedAt, { problem: "offline" });

describe("when a refresh of the app's own is due", () => {
  it("is 15 minutes after one that reached ILIAS or Alma, whatever else it said", () => {
    const read = { ilias: { entries: 3, events: 3 } } as unknown as RefreshRun["feeds"];
    for (const last of [
      run(0),
      run(0, { problem: "server" }),
      run(0, { problem: "offline", downloads: 2 }),
      run(0, { problem: "vpn-required", ...(read ? { feeds: read } : {}) }),
    ])
      for (const returning of [true, false]) expect(ownRefreshDueAt(0, [last], returning)).toBe(15 * MINUTE);
  });

  it("is ever later while the app stays open without a connection, never over 15 minutes", () => {
    const waits = [1, 2, 3, 4, 5, 9].map((failures) =>
      ownRefreshDueAt(0, [...Array.from({ length: failures }, (_, i) => lost(-i * MINUTE)), run(-MINUTE * 99)], false),
    );
    expect(waits).toEqual([1, 2, 4, 8, 15, 15].map((minutes) => minutes * MINUTE));
  });

  it("is 20 seconds after one without a connection when the student comes back", () => {
    expect(ownRefreshDueAt(0, [run(0, { problem: "vpn-required" })], true)).toBe(20_000);
  });

  it("is 15 minutes after a refresh that threw, which logged nothing", () => {
    expect(ownRefreshDueAt(MINUTE, [lost(0)], true)).toBe(16 * MINUTE);
  });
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
