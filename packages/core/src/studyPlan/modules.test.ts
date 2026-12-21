import { describe, expect, it } from "vitest";
import { publishedCalendar, semesterDates, type SemesterCalendar } from "../study/semester/calendar";
import { catalog, exam, state, studyData } from "../study/testFixtures";
import { plannedModules } from "./modules";
import { ownChapterList } from "./ownList";
import type { ChapterList } from "./types";

const SEMESTER = "WS 2026/27";
const MODULE = "B110";
const NO_EXAM_PERIODS: SemesterCalendar = { ...publishedCalendar(), examPeriods: [] };
const LECTURE_END = semesterDates(NO_EXAM_PERIODS, SEMESTER).lectureEnd;
const NON_WIWI_CATALOG = { ...catalog, department: "informatik" };

const ownList = (moduleCode = MODULE): ChapterList =>
  ownChapterList({
    moduleCode,
    semester: SEMESTER,
    source: "Skript",
    since: "2026-11-09",
    active: true,
    kept: false,
    chapters: [{ id: "k001", number: "1", title: "Grundlagen", pages: 20, minutes: null, parts: [] }],
  });

describe("plannedModules", () => {
  it("falls back to the semester's lectureEnd (estimated) when examPeriods is empty and no exam date exists", () => {
    const study = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      modules: [state(MODULE, { status: "running" })],
    });
    const list = ownList();

    expect(plannedModules(study, [list], "2026-11-10")).toEqual([{ list, exam: LECTURE_END, examEstimated: true }]);
    // Still planned on the last day of lectures itself.
    expect(plannedModules(study, [list], LECTURE_END)).toEqual([{ list, exam: LECTURE_END, examEstimated: true }]);
  });

  it("uses a student-entered own exam (not estimated) when examPeriods is empty", () => {
    const ownExamDate = "2027-02-20";
    const study = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      modules: [state(MODULE, { status: "running" })],
      events: [exam(ownExamDate, MODULE, { id: "own:b110", source: "own" })],
    });
    const list = ownList();

    expect(plannedModules(study, [list], "2026-11-10")).toEqual([{ list, exam: ownExamDate, examEstimated: false }]);
    // Even after lectureEnd, an upcoming own exam keeps the plan active.
    expect(plannedModules(study, [list], "2027-02-10")).toEqual([{ list, exam: ownExamDate, examEstimated: false }]);
  });

  it("preserves main examPeriod.start (estimated) for WiWi catalogs with examPeriods", () => {
    const study = studyData({
      modules: [state(MODULE, { status: "running" })],
    });
    const list = ownList();

    expect(plannedModules(study, [list], "2026-11-10")).toEqual([{ list, exam: "2027-01-29", examEstimated: true }]);
    // Once main exam period start has passed (and no specific exam date exists), no fallback to lectureEnd.
    expect(plannedModules(study, [list], "2027-02-01")).toEqual([]);
  });

  it("returns no plan once lectureEnd has passed and no exam date exists", () => {
    const study = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      modules: [state(MODULE, { status: "running" })],
    });
    const list = ownList();

    expect(plannedModules(study, [list], "2027-02-10")).toEqual([]);
  });

  it("returns no plan when the module's own or central exam has already passed, even before lectureEnd", () => {
    const list = ownList();
    const pastOwn = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      modules: [state(MODULE, { status: "running" })],
      events: [exam("2027-01-15", MODULE, { id: "own:b110-early", source: "own" })],
    });
    const pastCentral = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      modules: [state(MODULE, { status: "running" })],
      events: [exam("2027-01-15", MODULE, { id: "central:b110-early", source: "central" })],
    });

    expect(plannedModules(pastOwn, [list], "2027-01-20")).toEqual([]);
    expect(plannedModules(pastCentral, [list], "2027-01-20")).toEqual([]);
  });
});
