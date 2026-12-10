import type { CourseSeries, Session } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { parallelRows } from "./parallelRows";

const series = (id: string): CourseSeries => ({ id, moduleCode: "S100", kind: "exercise", title: id }) as CourseSeries;
const session = (seriesId: string, date: string, status: Session["status"] = "normal"): Session => ({ seriesId, date, startMinute: 855, endMinute: 945, status }) as Session;

describe("the list a shared box opens", () => {
  it("lists a course that begins later with its first session, which the box couldn't open (review 17.11.)", () => {
    // Wednesday 18.11.: Mathe's Übung, and a Mathe course whose first session is on 13.01. (the one on 06.01. is cancelled).
    const timetable = {
      series: [series("ubung"), series("later")],
      sessions: [session("ubung", "2026-11-18"), session("later", "2027-01-20"), session("later", "2027-01-06", "cancelled"), session("later", "2027-01-13")],
    };
    const rows = parallelRows(timetable, ["ubung", "later"], "2026-11-18");
    expect(rows.map(({ series: one, session: at, later }) => [one.id, at.date, later])).toEqual([
      ["ubung", "2026-11-18", false],
      ["later", "2027-01-13", true],
    ]);
  });

  it("leaves out a series with no session that day or after", () => {
    expect(parallelRows({ series: [series("gone")], sessions: [session("gone", "2026-11-11")] }, ["gone"], "2026-11-18")).toEqual([]);
  });
});
