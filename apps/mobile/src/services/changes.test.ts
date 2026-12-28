import { describe, expect, it } from "vitest";
import type { SessionChange, Timetable } from "@studium-autopilot/core";
import { loadUserState } from "../data/userRepo";
import { markTimetableChangesSeen, openTimetableChanges } from "./changes";
import { closeRuntime, raceDevice } from "./sync/testing/hookedRuntime";
import { setDevice } from "./runtime";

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
    expect([...rt.user.seenChanges.keys()]).toEqual([later.id]);
    await closeRuntime(rt);
  });
});
