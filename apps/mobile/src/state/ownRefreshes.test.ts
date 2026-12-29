import { describe, expect, it } from "vitest";
import type { RefreshRun } from "./connections";
import { ownRefreshDueAt } from "./ownRefreshes";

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
