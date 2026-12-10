import type { ExamPeriod, SemesterWeek, SemesterWeeks } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { semesterStrip } from "./semesterStrip";

const period = (estimated: boolean) => ({ estimated }) as ExamPeriod;
const week = (monday: string, kind: SemesterWeek["kind"], examPeriod: ExamPeriod | null = null) =>
  ({ monday, kind, examPeriod, lectureWeek: null, break: null }) as unknown as SemesterWeek;
const semester = (weeks: SemesterWeek[]) => ({ weeks, total: 0 }) as unknown as SemesterWeeks;

const weeks = [
  week("2026-10-05", "lectureFree"),
  week("2026-10-12", "lecture"),
  week("2026-11-09", "lecture"),
  week("2026-12-28", "break"),
  week("2027-02-01", "lecture", period(false)),
  week("2027-02-08", "lectureFree", period(true)),
];

describe("semesterStrip", () => {
  it("lets an exam period win over the lectures it overlaps", () => {
    expect(semesterStrip(semester(weeks), "2026-11-10").weeks.map((w) => w.kind)).toEqual(["free", "lecture", "lecture", "break", "exam", "exam"]);
  });

  it("marks the plan week and draws the weeks before it as past", () => {
    const strip = semesterStrip(semester(weeks), "2026-11-10");
    expect(strip.weeks.map((w) => [w.past, w.now])).toEqual([
      [true, false],
      [true, false],
      [false, true],
      [false, false],
      [false, false],
      [false, false],
    ]);
    expect(strip.nextWeek).toBe(false);
  });

  it("rings the coming week on a weekend", () => {
    const strip = semesterStrip(semester(weeks), "2026-11-08");
    expect(strip.weeks.find((w) => w.now)?.monday).toBe("2026-11-09");
    expect(strip.nextWeek).toBe(true);
  });

  it("lists only the kinds it draws, and whether an exam period is estimated", () => {
    const strip = semesterStrip(semester(weeks.slice(0, 3)), "2026-11-10");
    expect(strip.kinds).toEqual(["lecture", "free"]);
    expect(strip.examEstimated).toBe(false);
    expect(semesterStrip(semester(weeks), "2026-11-10").examEstimated).toBe(true);
  });
});
