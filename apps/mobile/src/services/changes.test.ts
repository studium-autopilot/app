import { describe, expect, it } from "vitest";
import { mergeRows, rowId, type SessionChange, type SyncRow, type Timetable } from "@studium-autopilot/core";
import { seenChangesOf } from "../data/seenChanges";
import { loadUserState } from "../data/userRepo";
import { syncRow } from "../data/userRows";
import { markTimetableChangesSeen, noteTimetableChanges, openTimetableChanges } from "./changes";
import { closeRuntime, raceDevice } from "./sync/testing/hookedRuntime";
import { setDevice, type Runtime } from "./runtime";

const TODAY = "2026-11-16";
const clock = { now: () => Date.UTC(2026, 10, 16, 8) };
const slot = (room: string) => ({ startMinute: 600, endMinute: 690, room, cancelled: false });
const moved = (date: string, room: string): SessionChange => ({
  id: `alma|vl|${date}|600`,
  seriesId: "alma|vl",
  date,
  courseKind: "lecture",
  at: 1,
  told: false,
  kind: "moved",
  before: slot("HS 1"),
  after: slot(room),
  room: true,
  time: false,
});
const timetable = (...changes: SessionChange[]) =>
  ({
    series: [],
    sessions: changes.map((c) => ({ seriesId: c.seriesId, date: c.date, status: "held", ...c.after })),
  }) as unknown as Timetable;

const seenRow = async (rt: Runtime) => (await syncRow(rt.db, "setting", "seenChanges")) as SyncRow;

/** The course's Wednesday as a feed reads it, the next one going on. */
const feed = (state: "held" | "cancelled" | "gone") => {
  const session = (date: string, status: string) => ({
    ...{ seriesId: "alma|vl", date, status },
    ...{ startMinute: 600, endMinute: 690, room: "HS 1" },
  });
  return {
    series: [{ id: "alma|vl", kind: "lecture" }],
    sessions: [...(state === "gone" ? [] : [session("2026-11-18", state)]), session("2026-11-25", "held")],
  } as unknown as Timetable;
};

describe("a timetable change seen on one device", () => {
  it("is seen on the others too, which found it themselves; the session's next change is news again", async () => {
    const { rt } = await raceDevice(7, clock);
    const change = moved("2026-11-18", "HS 5");
    await setDevice(rt, "sessionChanges", [change]);
    await markTimetableChangesSeen(rt, [change.id]);
    // What the other device reads from the synced row.
    const { seenChanges } = await loadUserState(rt.db);
    const again = moved("2026-11-18", "HS 7");
    const other = moved("2026-11-25", "HS 5");
    expect(openTimetableChanges([change, other], timetable(change, other), TODAY, seenChanges)).toEqual([other]);
    expect(openTimetableChanges([again], timetable(again), TODAY, seenChanges)).toEqual([again]);
    await closeRuntime(rt);
  });

  it("forgets what was seen once its day passed, so the row stays small", async () => {
    let now = clock.now();
    const { rt } = await raceDevice(8, { now: () => now });
    const [first, later] = [moved("2026-11-18", "HS 5"), moved("2026-12-02", "HS 5")];
    await setDevice(rt, "sessionChanges", [first, later]);
    await markTimetableChangesSeen(rt, [first.id]);
    now += 5 * 86_400_000;
    await markTimetableChangesSeen(rt, [later.id]);
    expect([...rt.user.seenChanges].map((key) => key.slice(0, 10))).toEqual([later.date]);
    expect((await seenRow(rt)).value).not.toContain(first.date);
    await closeRuntime(rt);
  });

  it("is seen on a device that knew the session from another time: the same change under another id", async () => {
    const { rt } = await raceDevice(9, clock);
    const here = moved("2026-11-18", "HS 5");
    const there = { ...here, id: "alma|vl|2026-11-18|630" };
    await setDevice(rt, "sessionChanges", [here]);
    await markTimetableChangesSeen(rt, [here.id]);
    expect(openTimetableChanges([there], timetable(there), TODAY, rt.user.seenChanges)).toEqual([]);
    await closeRuntime(rt);
  });

  it("stays seen when two devices without a connection each saw another one", async () => {
    const changes = [moved("2026-11-18", "HS 5"), moved("2026-11-25", "HS 5")];
    const rows: SyncRow[] = [];
    for (const [i, change] of changes.entries()) {
      const { rt } = await raceDevice(10 + i, clock);
      await setDevice(rt, "sessionChanges", changes);
      await markTimetableChangesSeen(rt, [change.id]);
      rows.push(await seenRow(rt));
      await closeRuntime(rt);
    }
    for (const order of [rows, [...rows].reverse()]) {
      const met = mergeRows(order).get(rowId(rows[0]!))!;
      const seen = seenChangesOf(JSON.parse(met.value));
      expect(openTimetableChanges(changes, timetable(...changes), TODAY, seen)).toEqual([]);
    }
  });

  it("is news again when the session comes back to what was seen: cancelled, held after all, cancelled once more", async () => {
    const { rt } = await raceDevice(12, clock);
    const read = (state: "held" | "cancelled" | "gone") => feed(state);
    const open = (after: Timetable) =>
      openTimetableChanges(rt.device.sessionChanges, after, TODAY, rt.user.seenChanges).map((one) => one.kind);
    for (const off of ["cancelled", "gone"] as const) {
      await noteTimetableChanges(rt, read("held"), read(off));
      expect(open(read(off))).toEqual(["cancelled"]);
      await markTimetableChangesSeen(
        rt,
        rt.device.sessionChanges.map((one) => one.id),
      );
      expect(open(read(off))).toEqual([]);
      await noteTimetableChanges(rt, read(off), read("held"));
      await markTimetableChangesSeen(
        rt,
        rt.device.sessionChanges.map((one) => one.id),
      );
      await noteTimetableChanges(rt, read("held"), read(off));
      expect(open(read(off))).toEqual(["cancelled"]);
      await markTimetableChangesSeen(
        rt,
        rt.device.sessionChanges.map((one) => one.id),
      );
      await noteTimetableChanges(rt, read(off), read("held"));
      await setDevice(rt, "sessionChanges", []);
    }
    await closeRuntime(rt);
  });

  it("is news again too where another device saw it without a connection, and its row comes only after that", async () => {
    // `first`: this device's first timetable has the lecture cancelled already, which is no change to it.
    for (const [off, first] of [
      ["cancelled", false],
      ["gone", false],
      ["cancelled", true],
    ] as const) {
      let now = clock.now();
      const [{ rt: here }, { rt: offline }] = [
        await raceDevice(14, { now: () => now }),
        await raceDevice(15, { now: () => now }),
      ];
      for (const rt of first ? [offline] : [here, offline]) await noteTimetableChanges(rt, feed("held"), feed(off));
      await markTimetableChangesSeen(
        offline,
        offline.device.sessionChanges.map((one) => one.id),
      );
      now += 3_600_000;
      await noteTimetableChanges(here, feed(off), feed("held"));
      // Unseen, a lecture that came back and went again is as this device first read it: no news.
      if (first)
        await markTimetableChangesSeen(
          here,
          here.device.sessionChanges.map((one) => one.id),
        );
      await noteTimetableChanges(here, feed("held"), feed(off));
      const rows = [await seenRow(offline), await seenRow(here)];
      for (const order of [rows, [...rows].reverse()]) {
        const seen = seenChangesOf(JSON.parse(mergeRows(order).get(rowId(rows[0]!))!.value));
        const open = openTimetableChanges(here.device.sessionChanges, feed(off), TODAY, seen);
        expect(open.map((one) => one.kind)).toEqual(["cancelled"]);
      }
      for (const rt of [here, offline]) await closeRuntime(rt);
    }
  });

  it("doesn't take a newer change of the session along that came while it was being marked", async () => {
    const { rt, hooks } = await raceDevice(13, clock);
    const [read, newer] = [moved("2026-11-18", "HS 5"), moved("2026-11-18", "HS 7")];
    await setDevice(rt, "sessionChanges", [read]);
    hooks.onTransaction = () => void (rt.device = { ...rt.device, sessionChanges: [newer] });
    await markTimetableChangesSeen(rt, [read.id]);
    expect(rt.device.sessionChanges).toEqual([newer]);
    expect(openTimetableChanges([newer], timetable(newer), TODAY, rt.user.seenChanges)).toEqual([newer]);
    await closeRuntime(rt);
  });
});
