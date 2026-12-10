import { describe, expect, it } from "vitest";
import type { ModuleState } from "../plan/status";
import { calendar, catalog, profile, state } from "../testFixtures";
import { semesterModules, type CourseMembership } from "./semesterModules";

const data = (modules: ModuleState[] = [], memberships: CourseMembership[] = []) => ({ catalog, calendar, profile: profile(), modules, memberships });

describe("Dieses Semester", () => {
  it("holds the model plan's modules of the current study semester, also before the start", () => {
    expect(semesterModules(data(), "2026-11-09")).toEqual(["B110", "B180", "E101", "S100", "S110"]);
    expect(semesterModules(data(), "2026-09-15")).toEqual(["B110", "B180", "E101", "S100", "S110"]);
  });

  it("adds what the student takes or registered for, and drops what is done", () => {
    const modules = [
      state("B180", { status: "passed", grade: 2.0 }),
      state("S100", { status: "recognised" }),
      state("E313", { status: "running" }),
      state("S111", { status: "registered" }),
    ];
    expect(semesterModules(data(modules), "2026-11-09")).toEqual(["B110", "E101", "E313", "S110", "S111"]);
  });

  it("follows a module the student moved to another semester", () => {
    expect(semesterModules(data([state("B110", { status: "planned", plannedSemester: "SS 2027" })]), "2026-11-09")).not.toContain("B110");
  });

  it("takes the courses of the student's Alma timetable this semester, even without a status", () => {
    const series = (moduleCode: string, source: "alma" | "central", semester = "WS 2026/27") =>
      ({ id: `${source}:${moduleCode}`, source, moduleCode, kind: "lecture" as const, title: moduleCode, semester });
    const timetable = { series: [series("E330", "alma"), series("E314", "central"), series("E315", "alma", "SS 2027")] };
    expect(semesterModules(data([state("B110", { status: "passed", grade: 2.0 })]), "2026-11-09", timetable)).toEqual(["B180", "E101", "E330", "S100", "S110"]);
  });

  it("takes the ILIAS courses and groups of this semester: named in the title, else by the middle of their period", () => {
    const member = (moduleCode: string, semester: string | null, period: [string, string] | null = null): CourseMembership => ({
      moduleCode, semester, period: period ? { start: period[0], end: period[1] } : null,
    });
    const memberships = [
      member("E330", "WS 2026/27"),
      // Open until the resit in April: still the winter's course.
      member("E331", null, ["2026-10-12", "2027-04-30"]),
      member("E313", null, ["2026-11-04", "2027-02-03"]),
    ];
    expect(semesterModules(data([], memberships), "2026-11-09")).toEqual(["B110", "B180", "E101", "E313", "E330", "E331", "S100", "S110"]);
  });

  it("leaves out an old ILIAS course the student is still a member of, one without any semester, and a done module", () => {
    const memberships: CourseMembership[] = [
      { moduleCode: "E330", semester: null, period: { start: "2026-04-13", end: "2026-07-24" } },
      { moduleCode: "E331", semester: "SS 2026", period: null },
      // The title wins over a period that would place it elsewhere.
      { moduleCode: "E333", semester: "SS 2026", period: { start: "2026-10-12", end: "2027-02-05" } },
      { moduleCode: "E313", semester: null, period: null },
      { moduleCode: "B110", semester: "WS 2026/27", period: null },
    ];
    const result = semesterModules(data([state("B110", { status: "passed", grade: 2.0 })], memberships), "2026-11-09");
    expect(result).toEqual(["B180", "E101", "S100", "S110"]);
  });
});

