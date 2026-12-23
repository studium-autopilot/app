import { describe, expect, it } from "vitest";
import type { ConnectionsSnapshot } from "../../state/connections";
import { dataAge, missingData, OLD_AFTER_MS } from "./dataState";

const NOON = Date.UTC(2026, 10, 16, 11, 0);
const TODAY = "2026-11-16";

type Parts = Parameters<typeof missingData>[0];
interface Given {
  stored?: boolean;
  central?: Partial<ConnectionsSnapshot["central"]>;
  refresh?: Partial<ConnectionsSnapshot["refresh"]>;
  runs?: ConnectionsSnapshot["refreshRuns"];
}
const connections = ({ stored = true, central = {}, refresh = {}, runs = [] }: Given = {}): Parts => ({
  uniLogin: { state: stored ? "verified" : "none", stored, userName: null, pausedUntil: null, interactive: null },
  central: { state: "current", checkedAt: NOON, notice: null, ...central },
  refresh: {
    running: false,
    step: null,
    progress: null,
    connected: false,
    downloaded: 0,
    runs: 1,
    counted: false,
    watched: false,
    outcome: "done",
    lastSuccessAt: NOON,
    problem: null,
    closed: null,
    ...refresh,
  },
  refreshRuns: runs,
});

describe("missingData", () => {
  const all = { dates: true, central: true, timetable: true, ilias: true };
  const nothing = { dates: false, central: false, timetable: false, ilias: false };

  it("misses nothing after a refresh", () => {
    expect(missingData(connections(), true)).toEqual(nothing);
  });

  it("misses everything before the first refresh, and without a login all but ILIAS, which can't come", () => {
    const never = { central: { checkedAt: null }, refresh: { lastSuccessAt: null } };
    expect(missingData(connections(never), false)).toEqual(all);
    expect(missingData(connections({ ...never, stored: false }), false)).toEqual({ ...all, ilias: false });
  });

  it("without a login has everything once the central data came", () => {
    expect(missingData(connections({ stored: false, refresh: { lastSuccessAt: null } }), true)).toEqual(nothing);
  });

  it("knows a feed was read by a refresh that failed elsewhere", () => {
    const given = {
      refresh: { lastSuccessAt: null, problem: "alma-changed" as const },
      runs: [
        {
          kind: "auto" as const,
          startedAt: NOON,
          ms: 1,
          problem: "alma-changed" as const,
          expired: false,
          downloads: 0,
          failure: null,
          feeds: { ilias: { deadlines: 0, unknownKind: 0, dates: 0, warnings: 0 } },
        },
      ],
    };
    expect(missingData(connections(given), true)).toEqual({ ...nothing, timetable: true });
  });

  it("takes a stop met before the first fetch for no data, and one after it for data", () => {
    const paused = connections({ central: { state: "paused" } });
    expect(missingData(paused, false)).toMatchObject({ central: true, dates: true });
    expect(missingData(paused, true)).toEqual(nothing);
  });
});

describe("dataAge", () => {
  it("says nothing while the data is fresh, nor before the first", () => {
    expect(dataAge(connections(), NOON + OLD_AFTER_MS - 1, TODAY)).toBeNull();
    const never = connections({ central: { checkedAt: null }, refresh: { lastSuccessAt: null, problem: "offline" } });
    expect(dataAge(never, NOON, TODAY)).toBeNull();
  });

  it("names the time once the data is hours old, with the day when it wasn't today", () => {
    expect(dataAge(connections(), NOON + OLD_AFTER_MS, TODAY)).toEqual({ text: "Stand 12:00", warn: false });
    expect(dataAge(connections(), NOON + 24 * 3_600_000, "2026-11-17")).toEqual({
      text: "Stand gestern, 12:00",
      warn: false,
    });
  });

  it("warns at once when the last update failed, not while the next one runs", () => {
    const failed = { problem: "offline" as const };
    expect(dataAge(connections({ refresh: failed }), NOON, TODAY)).toEqual({
      text: "Keine Verbindung · Stand 12:00",
      warn: true,
    });
    expect(dataAge(connections({ refresh: { problem: "server" } }), NOON, TODAY)?.text).toBe("Stand 12:00");
    expect(dataAge(connections({ refresh: { ...failed, running: true } }), NOON, TODAY)).toBeNull();
  });

  it("without a login goes by the central data", () => {
    const given = connections({ stored: false, refresh: { lastSuccessAt: null } });
    expect(dataAge(given, NOON + OLD_AFTER_MS, TODAY)?.text).toBe("Stand 12:00");
  });
});
