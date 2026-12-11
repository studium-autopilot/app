import { describe, expect, it } from "vitest";
import { deadline, exam, profile, series, studyData } from "../testFixtures";
import { examFrom } from "./exams";
import { remindsStudent, writesExam } from "./reminders";

const today = "2026-12-11";

describe("reminders with Alma series", () => {
  it("reminds for mandatory central deadlines and exams of an unplanned module present in the current-semester Alma timetable", () => {
    const base = studyData({ profile: profile({ track: "ba", studyStart: "WS 2026/27" }) });
    const withAlma = { ...base, almaSeries: [series("b321-ws26", { moduleCode: "B321", semester: "WS 2026/27" })] };
    const sheet = deadline("2026-12-18", "Abgabe B321", { moduleCode: "B321", topic: "required" });
    const test = exam("2027-02-01", "B321", { topic: "required" });

    expect(remindsStudent(sheet, base, today)).toBe(false);
    expect(remindsStudent(sheet, withAlma, today)).toBe(true);
    expect(writesExam(examFrom(test, base, today), base, today)).toBe(false);
    expect(writesExam(examFrom(test, withAlma, today), withAlma, today)).toBe(true);
  });
});
