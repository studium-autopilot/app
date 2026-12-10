import { describe, expect, it } from "vitest";
import { series, session } from "../testFixtures";
import { sessionRoom } from "./sessionRoom";
import type { Timetable } from "./sessions";

const vl = series("vl", { moduleCode: "S100" });
const ue = series("ue", { moduleCode: "S100", kind: "exercise", group: "Gruppe 2" });
const bwl = series("bwl", { moduleCode: "B110" });
const at = (start: number, end: number) => ({ date: "2026-11-12" as const, startMinute: start, endMinute: end });
// "2026-11-12, 10:15 - 11:45: Sitzung 5" as ILIAS names the folder.
const sitzung = at(615, 705);

describe("sessionRoom", () => {
  it("takes the room of the module's one event on that day whose time overlaps", () => {
    const timetable: Timetable = {
      series: [vl, ue, bwl],
      sessions: [session("vl", "2026-11-12", "10:15", "11:45", { room: "Kupferbau HS 25" }), session("ue", "2026-11-12", "14:15", "15:45", { room: "S 320" }), session("bwl", "2026-11-12", "10:15", "11:45", { room: "Neue Aula HS 9" })],
    };
    expect(sessionRoom(timetable, "S100", sitzung)).toBe("Kupferbau HS 25");
    expect(sessionRoom(timetable, "S100", at(840, 930))).toBe("S 320");
  });

  it("gives no room without a match: another day, another time, another module, or a cancelled event", () => {
    const timetable: Timetable = {
      series: [vl, bwl],
      sessions: [
        session("vl", "2026-11-13", "10:15", "11:45", { room: "Kupferbau HS 25" }),
        session("vl", "2026-11-12", "16:15", "17:45", { room: "Kupferbau HS 25" }),
        session("bwl", "2026-11-12", "10:15", "11:45", { room: "Neue Aula HS 9" }),
        session("vl", "2026-11-12", "10:15", "11:45", { room: "Kupferbau HS 25", status: "cancelled", cancelledBy: "source" }),
      ],
    };
    expect(sessionRoom(timetable, "S100", sitzung)).toBeNull();
    expect(sessionRoom({ series: [], sessions: [] }, "S100", sitzung)).toBeNull();
  });

  it("never guesses: two overlapping events in different rooms, or one online or without a room, give none", () => {
    const two: Timetable = {
      series: [vl, ue],
      sessions: [session("vl", "2026-11-12", "10:15", "11:45", { room: "Kupferbau HS 25" }), session("ue", "2026-11-12", "11:00", "12:30", { room: "S 320" })],
    };
    expect(sessionRoom(two, "S100", sitzung)).toBeNull();
    const online: Timetable = { series: [vl], sessions: [session("vl", "2026-11-12", "10:15", "11:45", { online: true })] };
    expect(sessionRoom(online, "S100", sitzung)).toBeNull();
    const unset: Timetable = { series: [vl, ue], sessions: [session("vl", "2026-11-12", "10:15", "11:45", { room: "Kupferbau HS 25" }), session("ue", "2026-11-12", "10:15", "11:45")] };
    expect(sessionRoom(unset, "S100", sitzung)).toBeNull();
  });

  it("agrees when parallel events name one room, and follows a moved event to its new room", () => {
    const same: Timetable = {
      series: [vl, ue],
      sessions: [session("vl", "2026-11-12", "10:15", "11:45", { room: "Kupferbau HS 25" }), session("ue", "2026-11-12", "11:00", "12:00", { room: "Kupferbau HS 25" })],
    };
    expect(sessionRoom(same, "S100", sitzung)).toBe("Kupferbau HS 25");
    const moved: Timetable = {
      series: [vl],
      sessions: [session("vl", "2026-11-12", "10:15", "11:45", { room: "Neue Aula HS 10", status: "changed", usual: { room: "Kupferbau HS 25", startMinute: 615, endMinute: 705 } })],
    };
    expect(sessionRoom(moved, "S100", sitzung)).toBe("Neue Aula HS 10");
  });

  it("takes the whole day for a session without a time, still only one room", () => {
    const timetable: Timetable = { series: [vl], sessions: [session("vl", "2026-11-12", "10:15", "11:45", { room: "Kupferbau HS 25" })] };
    expect(sessionRoom(timetable, "S100", { date: "2026-11-12", startMinute: null, endMinute: null })).toBe("Kupferbau HS 25");
  });
});
