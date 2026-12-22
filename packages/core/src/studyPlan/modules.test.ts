import { describe, expect, it } from "vitest";
import { publishedCalendar, semesterDates, type SemesterCalendar } from "../study/semester/calendar";
import { catalog, exam, profile, state, studyData } from "../study/testFixtures";
import { planExam, plannedModules } from "./modules";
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

  it("ignores a past exam from an earlier semester so a retaken failed module falls back to period.start or lectureEnd", () => {
    const list = ownList();
    const priorExam = exam("2026-07-20", MODULE, { id: "central:b110-ss26", source: "central" });
    const retakeNoPeriods = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      profile: profile({ studyStart: "SS 2026" }),
      modules: [state(MODULE, { status: "failed", plannedSemester: SEMESTER })],
      events: [priorExam],
    });
    const retakeWithPeriods = studyData({
      profile: profile({ studyStart: "SS 2026" }),
      modules: [state(MODULE, { status: "failed", plannedSemester: SEMESTER })],
      events: [priorExam],
    });

    expect(plannedModules(retakeNoPeriods, [list], "2026-11-10")).toEqual([
      { list, exam: LECTURE_END, examEstimated: true },
    ]);
    expect(plannedModules(retakeWithPeriods, [list], "2026-11-10")).toEqual([
      { list, exam: "2027-01-29", examEstimated: true },
    ]);
  });
});

describe("planExam", () => {
  it("returns null after lectureEnd when examPeriods is empty and no exam date is entered", () => {
    const study = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      modules: [state(MODULE, { status: "running" })],
    });

    expect(planExam(study, SEMESTER, MODULE, "2026-11-10")).toEqual({ date: LECTURE_END, estimated: true });
    expect(planExam(study, SEMESTER, MODULE, LECTURE_END)).toEqual({ date: LECTURE_END, estimated: true });
    expect(planExam(study, SEMESTER, MODULE, "2027-02-10")).toBeNull();
  });

  it("returns null after main examPeriod.start when undated, and returns an upcoming own exam if entered", () => {
    const undated = studyData({ modules: [state(MODULE, { status: "running" })] });
    expect(planExam(undated, SEMESTER, MODULE, "2027-01-29")).toEqual({ date: "2027-01-29", estimated: true });
    expect(planExam(undated, SEMESTER, MODULE, "2027-02-01")).toBeNull();

    const withOwn = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      modules: [state(MODULE, { status: "running" })],
      events: [exam("2027-02-20", MODULE, { id: "own:b110-late", source: "own" })],
    });
    expect(planExam(withOwn, SEMESTER, MODULE, "2027-02-10")).toEqual({ date: "2027-02-20", estimated: false });
  });

  it("ignores a prior-semester past exam but returns null for a past exam in the same semester", () => {
    const prior = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      profile: profile({ studyStart: "SS 2026" }),
      modules: [state(MODULE, { status: "failed", plannedSemester: SEMESTER })],
      events: [exam("2026-07-20", MODULE, { id: "central:b110-ss26", source: "central" })],
    });
    expect(planExam(prior, SEMESTER, MODULE, "2026-11-10")).toEqual({ date: LECTURE_END, estimated: true });

    const sameSemester = studyData({
      catalog: NON_WIWI_CATALOG,
      calendar: NO_EXAM_PERIODS,
      modules: [state(MODULE, { status: "running" })],
      events: [exam("2027-01-15", MODULE, { id: "own:b110-ws", source: "own" })],
    });
    expect(planExam(sameSemester, SEMESTER, MODULE, "2027-01-20")).toBeNull();
  });

  it("picks the earliest upcoming main exam period across disjoint department periods, then returns null once all started", () => {
    const calendar: SemesterCalendar = {
      ...publishedCalendar(),
      examPeriods: [
        { semester: SEMESTER, sitting: "main", start: "2027-02-15", end: "2027-02-26", estimated: true },
        { semester: SEMESTER, sitting: "main", start: "2027-01-29", end: "2027-02-05", estimated: true },
      ],
    };
    const study = studyData({ calendar, modules: [state(MODULE, { status: "running" })] });

    expect(planExam(study, SEMESTER, MODULE, "2026-11-10")).toEqual({ date: "2027-01-29", estimated: true });
    expect(planExam(study, SEMESTER, MODULE, "2027-02-01")).toEqual({ date: "2027-02-15", estimated: true });
    expect(planExam(study, SEMESTER, MODULE, "2027-02-20")).toBeNull();
  });
});
