import { describe, expect, it } from "vitest";
import { calendar } from "../testFixtures";
import { seriesDates, teachingDays } from "./teachingDays";
import { planWeek, semesterWeeks, weekPosition } from "./weeks";

describe("teaching days and lecture weeks", () => {
  it("skips breaks/holidays in weekly series and counts fortnightly rhythm from first occurrence", () => {
    const isTeaching = teachingDays(calendar);
    expect(seriesDates({ from: "2027-04-12", until: "2027-05-31", weekday: 4, everyWeeks: 1 }, isTeaching)).toEqual([
      "2027-04-15",
      "2027-04-22",
      "2027-04-29",
      "2027-05-13",
    ]);
    expect(seriesDates({ from: "2027-04-15", until: "2027-05-14", weekday: 1, everyWeeks: 2 }, () => true)).toEqual([
      "2027-04-19",
      "2027-05-03",
    ]);
  });

  it("aligns semesterWeeks, weekPosition (incl. part-break weeks & weekends), and planWeek", () => {
    const { weeks, total } = semesterWeeks(calendar, "WS 2026/27");
    expect(total).toBe(16);
    expect(weeks.find((w) => w.monday === "2026-12-21")).toMatchObject({ kind: "lecture", lectureWeek: 11 });
    expect(weekPosition(calendar, "2026-12-21")).toMatchObject({ kind: "lectures", week: 11 });
    expect(weekPosition(calendar, "2026-12-29")).toMatchObject({ kind: "break" });
    expect(weekPosition(calendar, "2027-02-10")).toMatchObject({ kind: "examPeriod", period: { sitting: "main" } });
    expect(weekPosition(calendar, "2026-10-18")).toMatchObject({ kind: "lectures", week: 2 });
    expect(planWeek("2026-10-18")).toEqual({
      monday: "2026-10-19",
      friday: "2026-10-23",
      sunday: "2026-10-25",
      shifted: true,
    });
  });
});
