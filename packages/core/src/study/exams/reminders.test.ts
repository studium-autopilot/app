import { describe, expect, it } from "vitest";
import type { ModuleState } from "../plan/status";
import type { CourseMembership } from "../rules/semesterModules";
import { event, exam, profile, state, studyData } from "../testFixtures";
import { examsInChosenSitting } from "./exams";
import { isMandatory, remindsStudent, writesExam } from "./reminders";

describe("isMandatory", () => {
  // Deep dive 22.11.: "Athene Mentoring: Anmeldung für Studentinnen (freiwillig)" and talks of followed groups rang.
  it("takes central dates marked Pflicht only, never a voluntary one or an offer of another topic", () => {
    expect(isMandatory(event({ start: "2027-01-15", title: "Rückmeldung", topic: "required" }))).toBe(true);
    expect(isMandatory(event({ start: "2026-12-01", title: "Vortrag: Anmeldung (freiwillig)", topic: "required", optional: true }))).toBe(false);
    for (const topic of ["engagement", "career", "scholarshipsAbroad", "courses", "leisure", "initiatives", "studies"] as const) {
      expect(isMandatory(event({ start: "2026-11-30", title: "Anmeldung", topic }))).toBe(false);
    }
    expect(isMandatory(event({ start: "2026-11-30", title: "Ohne Thema" }))).toBe(false);
  });

  // Review 23.11.: a missing `thema` must not silence a Klausur.
  it("takes an exam without a topic, but not a voluntary one", () => {
    expect(isMandatory(exam("2027-02-06", "B110"))).toBe(true);
    expect(isMandatory(exam("2027-02-06", "B110", { optional: true }))).toBe(false);
  });

  it("takes the student's own entries, their ILIAS deadlines and Alma's windows of their courses", () => {
    expect(isMandatory(event({ id: "own:1", source: "own", start: "2026-11-30", title: "Hausarbeit" }))).toBe(true);
    expect(isMandatory(event({ id: "ilias:exc/1/submission/a/2026-11-30", source: "ilias", start: "2026-11-30", title: "Blatt 4" }))).toBe(true);
    const window = event({ start: "2026-11-16", title: "Seminar", topic: "courses", course: { semester: "WS 2026/27", kind: "seminar" } });
    expect(isMandatory(window)).toBe(true);
  });
});

describe("remindsStudent", () => {
  const sheet = event({ id: "central:blatt", start: "2026-11-22", end: "2026-11-24", title: "B110 BWL: Abgabe Tutoriumsblatt III", category: "deadline", moduleCode: "B110", topic: "required" });
  const reminds = (studyStart: string, modules: ModuleState[] = []) => remindsStudent(sheet, studyData({ modules, profile: profile({ studyStart }) }), "2026-11-22");

  // Deep dive 22.11.: the third-semester student still got the first semester's Tutoriumsblatt.
  it("rings a module's deadline only while the student takes the module in the deadline's semester", () => {
    expect(reminds("WS 2026/27")).toBe(true);
    expect(reminds("WS 2025/26")).toBe(false);
    expect(reminds("WS 2025/26", [state("B110", { status: "running" })])).toBe(true);
    expect(reminds("WS 2026/27", [state("B110", { status: "passed", grade: 1.3 })])).toBe(false);
  });

  it("takes an enrollment's semester for its module, and always rings ILIAS's and the student's own", () => {
    const belegfrist = { ...sheet, id: "central:beleg", title: "Belegfrist B110 BWL", enrollsIn: { semester: "WS 2025/26", title: "BWL" } };
    expect(remindsStudent(belegfrist, studyData({ profile: profile({ studyStart: "WS 2025/26" }) }), "2026-11-22")).toBe(true);
    const fromIlias = { ...sheet, id: "ilias:exc/1/submission/a/2026-11-24", source: "ilias" as const, topic: undefined };
    expect(remindsStudent(fromIlias, studyData({ profile: profile({ studyStart: "WS 2025/26" }) }), "2026-11-22")).toBe(true);
  });
});

describe("writesExam", () => {
  const b110 = exam("2027-02-06", "B110", { id: "central:b110", topic: "required" });
  const zt = exam("2026-12-04", "S100", { id: "central:zt2", title: "Zwischentest 2 S100", interimTest: true, topic: "required" });
  const writes = (studyStart: string, modules: ModuleState[] = [], memberships: CourseMembership[] = []) => {
    const data = studyData({ events: [b110, zt], modules, memberships, profile: profile({ studyStart }) });
    return examsInChosenSitting(data, "2026-11-22").filter((e) => writesExam(e, data, "2026-11-22")).map((e) => e.event.id);
  };

  it("rings a first-semester module's exams for the cohort that takes it now", () => {
    expect(writes("WS 2026/27")).toEqual(["central:zt2", "central:b110"]);
  });

  // Deep dive 22.11.: a third-semester student who never entered grades got 14 reminders for last year's exams.
  it("leaves out the exams of a module the plan placed in an earlier semester, unless the student says they take it now", () => {
    expect(writes("WS 2025/26")).toEqual([]);
    expect(writes("WS 2025/26", [state("B110", { status: "registered" }), state("S100", { status: "failed" })])).toEqual(["central:zt2", "central:b110"]);
    expect(writes("WS 2025/26", [state("B110", { status: "planned", plannedSemester: "WS 2026/27" })])).toEqual(["central:b110"]);
  });

  // Review 23.11.: a module taken late without a status (its ILIAS course of this semester says so) lost its reminders.
  it("rings the exams of a module in 'Dieses Semester' by the student's ILIAS course of this semester", () => {
    expect(writes("WS 2025/26", [], [{ moduleCode: "B110", semester: "WS 2026/27", period: null }])).toEqual(["central:b110"]);
    expect(writes("WS 2025/26", [], [{ moduleCode: "B110", semester: "WS 2025/26", period: null }])).toEqual([]);
  });

  it("keeps own exams and exams of modules the catalog doesn't know", () => {
    const own = exam("2027-02-08", "B110", { id: "own:b110", source: "own" });
    const unknown = exam("2027-02-09", "X900", { id: "central:x900", topic: "required" });
    // Shown at all only because the student gave X900 a status (`isRelevantEvent`); then it rings like any module they take.
    const data = studyData({ events: [own, unknown], modules: [state("X900", { status: "registered" })], profile: profile({ studyStart: "WS 2025/26" }) });
    expect(examsInChosenSitting(data, "2026-11-22").filter((e) => writesExam(e, data, "2026-11-22")).map((e) => e.event.id)).toEqual(["own:b110", "central:x900"]);
  });
});
