import { describe, expect, it } from "vitest";
import { calendar } from "../testFixtures";
import { seriesDates, teachingDays } from "./teachingDays";
import { planWeek, semesterWeeks, weekPosition } from "./weeks";

describe("teaching days", () => {
  const isTeaching = teachingDays(calendar);

  it("are lecture days outside breaks and days off, whatever the weekday", () => {
    expect(isTeaching("2026-10-12")).toBe(true);
    expect(isTeaching("2026-10-11")).toBe(false);
    expect(isTeaching("2026-12-28")).toBe(false);
    expect(isTeaching("2027-05-06")).toBe(false);
    expect(isTeaching("2026-10-17")).toBe(true);
    expect(isTeaching("2027-02-08")).toBe(false);
  });

  it("use the estimate for unpublished semesters", () => {
    expect(isTeaching("2029-10-15")).toBe(true);
    expect(isTeaching("2029-12-27")).toBe(false);
  });

  it("drive weekly series around holidays", () => {
    const dates = seriesDates({ from: "2027-04-12", until: "2027-05-31", weekday: 4, everyWeeks: 1 }, isTeaching);
    // 6.5. Christi Himmelfahrt, 20.5. Pfingstpause, 27.5. Fronleichnam
    expect(dates).toEqual(["2027-04-15", "2027-04-22", "2027-04-29", "2027-05-13"]);
  });

  it("count a fortnightly rhythm from the first occurrence, not from the start day (bug #12)", () => {
    const dates = seriesDates({ from: "2027-04-15", until: "2027-05-14", weekday: 1, everyWeeks: 2 }, () => true);
    expect(dates).toEqual(["2027-04-19", "2027-05-03"]);
  });
});

describe("lecture weeks", () => {
  it("WS 2026/27 has 16; only 28.12.–03.01. has no teaching day", () => {
    const { weeks, total } = semesterWeeks(calendar, "WS 2026/27");
    expect(total).toBe(16);
    expect(weeks.filter((w) => w.kind === "break").map((w) => w.monday)).toEqual(["2026-12-28"]);
    expect(weeks.find((w) => w.lectureWeek === 1)?.monday).toBe("2026-10-12");
    expect(weeks.slice(0, 3).map((w) => w.kind)).toEqual(["lectureFree", "lectureFree", "lecture"]);
  });

  it("give the dashboard strip and the week counter one answer for a part-break week (bug #18)", () => {
    const { weeks } = semesterWeeks(calendar, "WS 2026/27");
    const week = weeks.find((w) => w.monday === "2026-12-21");
    const position = weekPosition(calendar, "2026-12-21");
    expect(week).toMatchObject({ kind: "lecture", lectureWeek: 11 });
    expect(position).toMatchObject({ kind: "lectures", week: 11 });
  });

  it("mark exam periods on the weeks they touch, also during lectures", () => {
    const { weeks } = semesterWeeks(calendar, "WS 2026/27");
    expect(weeks.find((w) => w.monday === "2027-01-25")).toMatchObject({ kind: "lecture", lectureWeek: 15, examPeriod: { sitting: "main" } });
    expect(weeks.find((w) => w.monday === "2027-03-29")?.examPeriod?.sitting).toBe("resit");
  });
});

describe("week position", () => {
  const cases: [string, object][] = [
    ["2026-10-01", { kind: "beforeLectures", daysUntil: 11 }],
    ["2026-10-11", { kind: "beforeLectures", daysUntil: 1 }],
    ["2026-10-15", { kind: "lectures", week: 1, total: 16, examPeriod: null }],
    ["2026-12-29", { kind: "break", break: { kind: "christmas", end: "2027-01-06" } }],
    ["2027-01-07", { kind: "lectures", week: 12 }],
    ["2027-02-02", { kind: "lectures", week: 16, examPeriod: { sitting: "main" } }],
    ["2027-02-10", { kind: "examPeriod", period: { sitting: "main", end: "2027-02-13" } }],
    ["2027-03-01", { kind: "lectureFree" }],
  ];
  it.each(cases)("%s", (date, expected) => {
    expect(weekPosition(calendar, date)).toMatchObject(expected);
  });

  it("counts the coming week on Saturday and Sunday, days stay on the day", () => {
    expect(weekPosition(calendar, "2026-10-18")).toMatchObject({ kind: "lectures", week: 2 });
    expect(weekPosition(calendar, "2026-10-16")).toMatchObject({ kind: "lectures", week: 1 });
    expect(planWeek("2026-10-18")).toEqual({ monday: "2026-10-19", friday: "2026-10-23", sunday: "2026-10-25", shifted: true });
    expect(planWeek("2026-10-23").monday).toBe("2026-10-19");
    expect(planWeek("2026-10-24").monday).toBe("2026-10-26");
  });

  it("can be asked about the first study semester before it starts", () => {
    expect(weekPosition(calendar, "2026-09-15", "WS 2026/27")).toMatchObject({ kind: "beforeLectures", daysUntil: 27 });
    expect(weekPosition(calendar, "2026-09-15")).toMatchObject({ kind: "lectureFree", semester: { name: "SS 2026" } });
  });
});
