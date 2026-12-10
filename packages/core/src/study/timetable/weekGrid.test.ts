import { describe, expect, it } from "vitest";
import { at, calendar, series, session } from "../testFixtures";
import type { Timetable } from "./sessions";
import { weekGrid } from "./weekGrid";

const timetable: Timetable = {
  series: [
    series("b110-vl", { moduleCode: "B110", title: "Einführung in die BWL" }),
    series("b110-ue", { moduleCode: "B110", kind: "exercise", group: "Gruppe 2" }),
    series("s100-vl", { moduleCode: "S100" }),
    series("e101-tut", { moduleCode: "E101", kind: "tutorial" }),
    series("s110-vl", { moduleCode: "S110" }),
    series("e170-lab", { moduleCode: "E170", kind: "exercise" }),
    series("kolloquium", { kind: "other", title: "Kolloquium" }),
  ],
  sessions: [
    session("b110-vl", "2026-11-10", "10:15", "11:45"),
    session("b110-ue", "2026-11-10", "10:15", "11:45"),
    session("s100-vl", "2026-11-11", "08:15", "09:45", { status: "cancelled" }),
    session("e101-tut", "2026-11-23", "10:15", "11:45"),
    session("e101-tut", "2026-11-30", "10:15", "11:45"),
    session("s110-vl", "2026-11-12", "12:15", "13:45", { status: "changed", room: "HS 9" }),
    session("e170-lab", "2026-11-13", "14:15", "15:45", { online: true }),
    session("kolloquium", "2026-11-14", "09:00", "12:00"),
    session("b110-vl", "2026-12-22", "10:15", "11:45"),
    session("s100-vl", "2026-12-23", "08:15", "09:45", { status: "cancelled" }),
    session("s100-vl", "2026-12-30", "08:15", "09:45", { status: "cancelled" }),
  ],
};
const now = at("2026-11-10", "10:30");

describe("week grid", () => {
  const grid = weekGrid(timetable, calendar, "2026-11-09", now);
  const item = (seriesId: string) => grid.items.find((i) => i.seriesId === seriesId && !i.placeholder);

  it("shows Monday to Friday plus a weekend day with sessions, bounds from the whole semester", () => {
    expect(grid.days).toEqual(["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14"]);
    // S100 at 8:15 is cancelled every time, so the grid starts with the colloquium at 9:00
    expect([grid.startMinute, grid.endMinute]).toEqual([9 * 60, 16 * 60]);
    expect([grid.isoWeek, grid.weeksFromToday, grid.semester]).toEqual([46, 0, "WS 2026/27"]);
    const christmas = weekGrid(timetable, calendar, "2026-12-21", now);
    expect([christmas.startMinute, christmas.endMinute]).toEqual([grid.startMinute, grid.endMinute]);
  });

  it("draws a c.t. lecture over its whole block and an exercise exactly, side by side", () => {
    expect(item("b110-vl")).toMatchObject({ startMinute: 615, endMinute: 705, blockStart: 600, blockEnd: 720, lane: 0, lanes: 2 });
    expect(item("b110-ue")).toMatchObject({ blockStart: 615, blockEnd: 705, lane: 1, lanes: 2, group: "Gruppe 2" });
  });

  it("colours by module for the whole semester; a session without module stays neutral", () => {
    expect(item("b110-vl")?.colour).toBe(1);
    expect(item("e170-lab")?.colour).toBe(3);
    expect(item("kolloquium")?.colour).toBe(0);
  });

  it("flags what the course itself changes or cancels", () => {
    expect(item("s100-vl")).toMatchObject({ cancelReason: "cancelled", exception: true });
    expect(item("s110-vl")).toMatchObject({ status: "changed", room: "HS 9", exception: true, cancelReason: null });
    expect(item("e170-lab")).toMatchObject({ online: true, exception: false });
    expect(grid.hasOnline).toBe(true);
  });

  it("marks today and the session running now", () => {
    expect(item("b110-vl")).toMatchObject({ today: true, now: true });
    expect(item("s100-vl")).toMatchObject({ today: false, now: false });
  });

  it("shows a course that starts later as a pale box at its slot, moved aside from real ones", () => {
    const pale = grid.items.find((i) => i.placeholder);
    expect(pale).toMatchObject({ seriesId: "e101-tut", date: "2026-11-09", startsOn: "2026-11-23", aside: false });
    const overlapping = weekGrid({ ...timetable, sessions: [...timetable.sessions, session("b110-vl", "2026-11-16", "10:15", "11:45")] }, calendar, "2026-11-16", now);
    expect(overlapping.items.find((i) => i.placeholder)).toMatchObject({ date: "2026-11-16", aside: true });
    expect(overlapping.items.find((i) => i.seriesId === "b110-vl")).toMatchObject({ leaveRoom: true, lanes: 1 });
    expect(weekGrid(timetable, calendar, "2026-11-23", now).items.filter((i) => i.placeholder)).toEqual([]);
  });

  it("keeps a cancellation for a break quiet", () => {
    const week = weekGrid(timetable, calendar, "2026-12-21", now);
    expect(week.items.find((i) => i.seriesId === "s100-vl")).toMatchObject({ cancelReason: "break", exception: false });
    expect(week.items.find((i) => i.seriesId === "b110-vl")?.cancelReason).toBeNull();
  });

  it("says why a week is empty instead of drawing boxes", () => {
    expect(weekGrid(timetable, calendar, "2026-12-28", now)).toMatchObject({ items: [], empty: { kind: "break", break: { kind: "christmas" } } });
    expect(weekGrid(timetable, calendar, "2026-10-05", now).empty).toEqual({ kind: "beforeLectures", lectureStart: "2026-10-12" });
    expect(weekGrid(timetable, calendar, "2027-02-15", now).empty).toEqual({ kind: "lectureFree" });
    expect(weekGrid(timetable, calendar, "2027-01-11", now).empty).toEqual({ kind: "noSessions" });
  });
});
