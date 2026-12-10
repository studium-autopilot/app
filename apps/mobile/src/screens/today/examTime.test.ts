import type { Exam, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { monthStarts } from "../../ui/examSeason";
import { examTime } from "./examTime";

function exam(date: string, code: string, overrides: Partial<Exam> = {}): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return { event, moduleCode: code, date, sitting: "main", interimTest: false, estimated: false, done: false, open: true, ...overrides };
}

describe("Heute in the exam season", () => {
  const today = "2027-02-08";
  const exams = [
    exam("2027-01-30", "B180", { open: false }),
    exam("2027-02-08", "S100"),
    exam("2027-02-12", "S110", { done: true, open: false }),
    exam("2027-03-01", "B290"),
    exam("2027-04-01", "B110", { sitting: "resit" }),
  ];

  it("takes the week's place only after the lectures, when the week is empty; in a lecture week with an exam near it stands above it", () => {
    expect(examTime({ kind: "lectureFree" }, exams, today, false)?.aboveWeek).toBe(false);
    expect(examTime(null, exams, today, false)?.aboveWeek).toBe(true);
    expect(examTime({ kind: "noSessions" }, exams, today, false)?.aboveWeek).toBe(true);
    expect(examTime({ kind: "beforeLectures", lectureStart: "2027-04-19" }, exams, today, false)).toBeNull();
  });

  it("shows the exams still to write within six weeks, on days from today to the last of them", () => {
    const time = examTime({ kind: "lectureFree" }, exams, today, false)!;
    expect(time.exams.map((e) => e.moduleCode)).toEqual(["S100", "B290"]);
    expect(time.strip.days[0]).toMatchObject({ date: "2027-02-08", today: true, mark: "exam" });
    expect(time.strip.days.at(-1)).toMatchObject({ date: "2027-03-01", mark: "exam" });
    expect(time.strip.days).toHaveLength(22);
    expect(time.strip.pins.map((p) => [p.exam.moduleCode, p.index, p.state])).toEqual([
      ["S100", 0, "open"],
      ["B290", 21, "open"],
    ]);
  });

  it("names the months under the strip, which runs from February into March (\"28 1\" had no month, review o1)", () => {
    const time = examTime({ kind: "lectureFree" }, exams, today, false)!;
    expect(monthStarts(time.strip.days)).toEqual([
      { index: 0, month: 2 },
      { index: 21, month: 3 },
    ]);
  });

  it("draws at least a week of days, and nothing when no exam is ahead", () => {
    const one = examTime({ kind: "lectureFree" }, [exam("2027-02-09", "S100")], today, false)!;
    expect(one.strip.days.map((d) => d.date)).toEqual(["2027-02-08", "2027-02-09", "2027-02-10", "2027-02-11", "2027-02-12", "2027-02-13", "2027-02-14"]);
    expect(examTime({ kind: "lectureFree" }, [exam("2027-02-01", "S100", { open: false })], today, false)).toBeNull();
    expect(examTime({ kind: "lectureFree" }, [], today, false)).toBeNull();
  });
});
