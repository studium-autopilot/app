import { describe, expect, it } from "vitest";
import type { ConnectionsSnapshot } from "../../state/connections";
import { dataAge, missingData, OLD_AFTER_MS } from "./dataState";

const NOON = Date.UTC(2026, 10, 16, 11, 0);
const TODAY = "2026-11-16";
const HOUR = 3_600_000;
const NEVER = { ilias: null, alma: null };

type Parts = Parameters<typeof missingData>[0];
interface Given {
  stored?: boolean;
  central?: Partial<ConnectionsSnapshot["central"]>;
  refresh?: Partial<ConnectionsSnapshot["refresh"]>;
}
const connections = ({ stored = true, central = {}, refresh = {} }: Given = {}): Parts => ({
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
    silent: false,
    reading: false,
    outcome: "done",
    lastSuccessAt: NOON,
    feedsReadAt: { ilias: NOON, alma: NOON },
    documentsReadAt: NOON,
    problem: null,
    closed: null,
    ...refresh,
  },
});

describe("missingData", () => {
  const all = { dates: true, central: true, timetable: true, ilias: true };
  const nothing = { dates: false, central: false, timetable: false, ilias: false };

  it("misses nothing after a refresh", () => {
    expect(missingData(connections(), true)).toEqual(nothing);
  });

  it("misses everything before the first refresh, and without a login all but ILIAS, which can't come", () => {
    const never = { central: { checkedAt: null }, refresh: { feedsReadAt: NEVER } };
    expect(missingData(connections(never), false)).toEqual(all);
    expect(missingData(connections({ ...never, stored: false }), false)).toEqual({ ...all, ilias: false });
  });

  it("without a login has everything once the central data came", () => {
    expect(missingData(connections({ stored: false, refresh: { feedsReadAt: NEVER } }), true)).toEqual(nothing);
  });

  it("tells the feeds apart, whatever else a refresh got", () => {
    expect(missingData(connections({ refresh: { feedsReadAt: { ilias: NOON, alma: null } } }), true)).toEqual({
      ...nothing,
      timetable: true,
    });
    // Set up at home: the first start's central fetch worked, ILIAS and Alma need eduVPN.
    const atHome = { lastSuccessAt: NOON, problem: "vpn-required" as const, feedsReadAt: NEVER };
    expect(missingData(connections({ refresh: atHome }), true)).toEqual({
      dates: true,
      central: false,
      timetable: true,
      ilias: true,
    });
  });

  it("takes a first fetch whose dates failed for no data", () => {
    expect(missingData(connections({ central: { state: "stale" } }), false)).toMatchObject({ dates: true });
    expect(missingData(connections({ central: { state: "stale" } }), true)).toEqual(nothing);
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
    const never = connections({ central: { checkedAt: null }, refresh: { feedsReadAt: NEVER, problem: "offline" } });
    expect(dataAge(never, NOON, TODAY)).toBeNull();
  });

  it("names the time once the data is hours old, with the day when it wasn't today", () => {
    expect(dataAge(connections(), NOON + OLD_AFTER_MS, TODAY)).toEqual({ text: "Stand 12:00", warn: false });
    expect(dataAge(connections(), NOON + 24 * HOUR, "2026-11-17")).toEqual({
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
    // The open app's own check: the line would blink at every try without a connection.
    expect(dataAge(connections({ refresh: { ...failed, running: true, silent: true } }), NOON, TODAY)).not.toBeNull();
  });

  it("doesn't greet a launch whose refresh is reading, and stays once that part failed (Philip, 29.12.: it flashed and the page jumped)", () => {
    const old = { feedsReadAt: { ilias: NOON - 66 * HOUR, alma: NOON - 66 * HOUR } };
    // Before the refresh's first request, then while it reads.
    expect(dataAge(connections({ refresh: { ...old, reading: true } }), NOON, TODAY)).toBeNull();
    expect(dataAge(connections({ refresh: { ...old, reading: true, running: true } }), NOON, TODAY)).toBeNull();
    // The feeds didn't come, the documents still load.
    expect(dataAge(connections({ refresh: { ...old, running: true } }), NOON, TODAY)).not.toBeNull();
    expect(dataAge(connections({ refresh: { ...old, problem: "vpn-required" } }), NOON, TODAY)?.warn).toBe(true);
    // The open app's own check changes nothing on the page.
    const silent = { ...old, reading: true, running: true, silent: true };
    expect(dataAge(connections({ refresh: silent }), NOON, TODAY)).not.toBeNull();
  });

  it("is as old as its oldest part, so a refresh of the documents alone makes nothing newer", () => {
    const later = NOON + 4 * HOUR;
    const old = connections({ refresh: { lastSuccessAt: later } });
    expect(dataAge(old, later, TODAY)?.text).toBe("Stand 12:00");
    const alma = connections({
      central: { checkedAt: later },
      refresh: { lastSuccessAt: later, feedsReadAt: { ilias: later, alma: NOON } },
    });
    expect(dataAge(alma, later, TODAY)?.text).toBe("Stand 12:00");
  });

  it("without a login goes by the central data", () => {
    const given = connections({ stored: false, refresh: { feedsReadAt: NEVER } });
    expect(dataAge(given, NOON + OLD_AFTER_MS, TODAY)?.text).toBe("Stand 12:00");
  });
});
