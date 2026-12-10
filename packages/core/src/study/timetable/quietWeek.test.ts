import { describe, expect, it } from "vitest";
import { at, calendar, series, session } from "../testFixtures";
import { quietWeek } from "./quietWeek";
import type { Timetable } from "./sessions";

const timetable: Timetable = {
  series: [series("b110-vl", { moduleCode: "B110" }), series("s100-vl", { moduleCode: "S100" }), series("e101-vl", { moduleCode: "E101", semester: "SS 2027" })],
  sessions: [
    session("b110-vl", "2026-12-22", "10:15", "11:45"),
    session("s100-vl", "2027-01-07", "08:15", "09:45"),
    session("b110-vl", "2027-02-02", "10:15", "11:45"),
    session("e101-vl", "2027-04-13", "10:15", "11:45"),
  ],
};
const now = at("2026-11-18", "16:00");

describe("a week without sessions", () => {
  it("in the Christmas break points to the week lectures meet again", () => {
    expect(quietWeek(timetable, calendar, "2026-12-28", now)).toMatchObject({ examPeriod: null, nextTeachingWeek: "2027-01-04" });
  });

  it("after the lectures names the exam period it lies in, the next semester's lectures and the first week the timetable has", () => {
    // KW 14 2027 overlaps the WS resit period (estimated); SS 2027 lectures begin Mon 12.04.
    const week = quietWeek(timetable, calendar, "2027-03-29", now);
    expect(week.examPeriod).toMatchObject({ sitting: "resit", estimated: true });
    expect(week.lecturesFrom).toEqual({ date: "2027-04-12", estimated: false });
    expect(week.nextTeachingWeek).toBe("2027-04-12");
  });

  it("before the lectures names their start in the same semester", () => {
    expect(quietWeek(timetable, calendar, "2026-10-05", now).lecturesFrom.date).toBe("2026-10-12");
  });

  it("has no next week where the timetable holds none (the next semester not in Alma yet)", () => {
    const winterOnly: Timetable = { series: timetable.series, sessions: timetable.sessions.slice(0, 3) };
    const week = quietWeek(winterOnly, calendar, "2027-03-08", now);
    expect(week).toMatchObject({ examPeriod: null, nextTeachingWeek: null });
    expect(week.lecturesFrom.date).toBe("2027-04-12");
  });
});
