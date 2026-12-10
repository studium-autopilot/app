import { describe, expect, it } from "vitest";
import type { EventState, StudyEvent } from "../../events/types";
import type { ModuleState } from "../plan/status";
import { event, eventState, exam, state, studyData } from "../testFixtures";
import { allExams, doneInEarlierSemester, examOf, examSemester, examsInChosenSitting, upcomingExams } from "./exams";

// Invented module codes the catalog doesn't know. Their events count because the student takes each: their Alma timetable lists a
// course of it with an enrollment window (`courseWindows`, `takesUncatalogued`).
const EVENTS: StudyEvent[] = [
  exam("2027-02-06", "X100", { id: "central:x100", startMinute: 600 }),
  exam("2027-02-06", "X100", { id: "central:x100-zt3", title: "Zwischentest 3 X100", interimTest: true }),
  exam("2026-11-13", "X100", { id: "central:x100-zt1", title: "Zwischentest 1 X100", interimTest: true }),
  event({ id: "central:phase", start: "2027-01-29", end: "2027-02-13", title: "Klausurphase", category: "exam" }),
  exam("2027-04-01", "X100", { id: "central:x100-resit", title: "Nachholklausur X100", resit: true }),
  exam("2027-01-30", "X200", { id: "central:x200" }),
  exam("2027-02-10", "X300", { id: "central:x300", cancelled: true }),
  exam("2027-02-12", "X400", { id: "own:x400", source: "own" }),
];
const MODULES: ModuleState[] = [state("X200", { status: "recognised" })];
const TAKEN: StudyEvent[] = ["X100", "X200", "X300", "X500"].map((code) =>
  event({
    id: `central:enrollment/${code}`,
    start: "2026-10-01",
    title: `Vorlesung ${code}`,
    category: "deadline",
    moduleCode: code,
    registration: { kind: "course", from: "2026-10-01", until: "2026-10-20" },
    course: { semester: "WS 2026/27", kind: "lecture" },
  }),
);
const data = (events: StudyEvent[] = EVENTS, modules: ModuleState[] = MODULES, eventStates: EventState[] = []) =>
  studyData({ events, modules, eventStates, courseWindows: TAKEN });
const days = (exams: { date: string; moduleCode?: string; interimTest: boolean }[]) =>
  exams.map((e) => `${e.date} ${e.moduleCode ?? "-"}${e.interimTest ? " zt" : ""}`);

describe("exams", () => {
  it("one per module, day and kind; an interim test never hides the exam; no exam periods, nothing cancelled", () => {
    expect(days(allExams(data(), "2026-10-18"))).toEqual([
      "2026-11-13 X100 zt", "2027-01-30 X200", "2027-02-06 X100 zt", "2027-02-06 X100", "2027-02-12 X400", "2027-04-01 X100",
    ]);
    const x200 = allExams(data(), "2026-10-18").find((e) => e.moduleCode === "X200");
    expect(x200).toMatchObject({ done: true, open: false, moduleStatus: "recognised" });
  });

  it("keeps the central row when the student entered the same exam too", () => {
    const own = exam("2027-02-06", "X100", { id: "own:copy", source: "own" });
    const exams = allExams(data([own, ...EVENTS]), "2026-10-18").filter((e) => e.moduleCode === "X100" && !e.interimTest && e.date === "2027-02-06");
    expect(exams.map((e) => e.event.id)).toEqual(["central:x100"]);
  });

  it("drops hidden events and those of modules outside the plan, keeps the student's own", () => {
    const hidden = data(EVENTS, MODULES, [eventState("own:x400", { hidden: true })]);
    expect(allExams(hidden, "2026-10-18").some((e) => e.moduleCode === "X400")).toBe(false);
    const focus = [exam("2027-02-01", "E313", { id: "central:e313" }), exam("2027-02-02", "E314", { id: "own:e314", source: "own" })];
    expect(days(allExams(data(focus, []), "2026-10-18"))).toEqual(["2027-02-02 E314"]);
    expect(days(allExams(data(focus, [state("E313", { status: "planned" })]), "2026-10-18"))).toEqual(["2027-02-01 E313", "2027-02-02 E314"]);
  });
});

describe("upcoming exams", () => {
  it("skip interim tests, recognised modules, cancelled exams and the resit", () => {
    expect(days(upcomingExams(data(), "2026-10-18", 4))).toEqual(["2027-02-06 X100", "2027-02-12 X400"]);
  });

  it("include every exam of the last day, so a second exam on that day isn't dropped (bug #4)", () => {
    const second = exam("2027-02-06", "X500", { id: "central:x500" });
    expect(days(upcomingExams(data([...EVENTS, second]), "2026-10-18", 1))).toEqual(["2027-02-06 X500", "2027-02-06 X100"]);
  });

  it("drop ticked and past exams", () => {
    const ticked = data(EVENTS, MODULES, [eventState("central:x100", { done: true })]);
    expect(days(upcomingExams(ticked, "2026-10-18", 4))).toEqual(["2027-02-12 X400"]);
    expect(days(upcomingExams(data(), "2027-02-07", 4))).toEqual(["2027-02-12 X400"]);
  });

  it("follow the chosen sitting: a module written in the Nachholtermin counts there (bug #3)", () => {
    const resit = data(EVENTS, [...MODULES, state("X100", { status: "registered", examSitting: "resit" })]);
    expect(days(upcomingExams(resit, "2026-10-18", 4))).toEqual(["2027-02-12 X400", "2027-04-01 X100"]);
    expect(days(examsInChosenSitting(resit, "2026-10-18").filter((e) => e.moduleCode === "X100"))).toEqual([
      "2026-11-13 X100 zt", "2027-02-06 X100 zt", "2027-04-01 X100",
    ]);
  });

  it("add the resit after a fail", () => {
    const failed = data(EVENTS, [...MODULES, state("X100", { status: "failed" })]);
    expect(days(upcomingExams(failed, "2027-02-20", 4))).toEqual(["2027-04-01 X100"]);
  });
});

describe("exam of a module", () => {
  it("is the next open one, else the last written; none once recognised", () => {
    expect(examOf(data(), "2026-10-18", "X100")?.date).toBe("2027-02-06");
    expect(examOf(data(), "2027-02-20", "X100")?.date).toBe("2027-02-06");
    expect(examOf(data(), "2026-10-18", "X200")).toBeNull();
    expect(examOf(data(), "2026-10-18", "X300")).toBeNull();
  });

  it("stays visible as done once ticked", () => {
    const ticked = data(EVENTS, MODULES, [eventState("central:x100", { done: true })]);
    expect(examOf(ticked, "2026-10-18", "X100")).toMatchObject({ date: "2027-02-06", done: true, open: false });
  });

  it("switches to the resit after a fail or when chosen, and can be asked for a sitting", () => {
    expect(examOf(data(EVENTS, [state("X100", { status: "failed" })]), "2027-02-20", "X100")?.date).toBe("2027-04-01");
    expect(examOf(data(EVENTS, [state("X100", { examSitting: "resit" })]), "2026-10-18", "X100")?.date).toBe("2027-04-01");
    expect(examOf(data(EVENTS, [state("X100", { examSitting: "resit" })]), "2026-10-18", "X100", "main")?.date).toBe("2027-02-06");
    expect(examOf(data(EVENTS, [state("X400", { examSitting: "resit" })]), "2026-10-18", "X400")).toBeNull();
  });

  it("after passing, only an exam that took place counts", () => {
    const passed = data(EVENTS, [state("X100", { status: "passed" })]);
    expect(examOf(passed, "2027-02-20", "X100")?.date).toBe("2027-02-06");
    expect(examOf(passed, "2027-01-20", "X100")).toBeNull();
  });

  it("is never another cohort's exam of a module passed in an earlier semester (review r2: B110 \"Prüfung Sa 06.02.\")", () => {
    const earlier = data(EVENTS, [state("X100", { status: "passed", grade: 2.3, plannedSemester: "WS 2025/26" })]);
    expect(examOf(earlier, "2027-02-20", "X100")).toBeNull();
    const now = data(EVENTS, [state("X100", { status: "passed", grade: 2.3, plannedSemester: "WS 2026/27" })]);
    expect(examOf(now, "2027-02-20", "X100")?.date).toBe("2027-02-06");
  });
});

describe("an exam's semester and a module done before it", () => {
  const exams = allExams(data(), "2026-10-18");
  const byId = (id: string) => exams.find((e) => e.event.id === id)!;

  it("takes the exam period's semester, so the winter's Nachholtermin in April stays in the winter; else the day's", () => {
    expect(examSemester(byId("central:x100"), data().calendar)).toBe("WS 2026/27");
    expect(examSemester(byId("central:x100-resit"), data().calendar)).toBe("WS 2026/27");
    expect(examSemester(byId("central:x100-zt1"), data().calendar)).toBe("WS 2026/27");
    expect(examSemester({ ...byId("central:x100"), date: "2027-05-10" }, data().calendar)).toBe("SS 2027");
  });

  it("is another cohort's exam once the module was passed or recognised in an earlier semester; unknown without its semester", () => {
    const done = (modules: ModuleState[]) => doneInEarlierSemester(byId("central:x100-resit"), data(EVENTS, modules));
    expect(done([state("X100", { status: "passed", grade: 2.3, plannedSemester: "SS 2026" })])).toBe(true);
    expect(done([state("X100", { status: "recognised", plannedSemester: "WS 2025/26" })])).toBe(true);
    expect(done([state("X100", { status: "passed", grade: 2.3, plannedSemester: "WS 2026/27" })])).toBe(false);
    expect(done([state("X100", { status: "passed", grade: 2.3 })])).toBe(false);
    expect(done([state("X100", { status: "failed", plannedSemester: "SS 2026" })])).toBe(false);
    const passedEarlier = data(EVENTS, [state("X100", { status: "passed", plannedSemester: "SS 2026" })]);
    expect(doneInEarlierSemester(byId("central:x100-zt3"), passedEarlier)).toBe(false);
  });

  it("never hides an exam the student marked as theirs, nor one of a module retaken (its \"Semester\" may be the first try's)", () => {
    const passed = (overrides: Partial<ModuleState> = {}) => [state("X100", { status: "passed", grade: 2.3, plannedSemester: "SS 2026", ...overrides })];
    // Failed in an earlier semester, passed on the retake here, the field not updated: the retake is the student's exam.
    expect(doneInEarlierSemester(byId("central:x100"), data(EVENTS, passed({ attempt: 2 })))).toBe(false);
    // Ticked as written.
    expect(doneInEarlierSemester(byId("central:x100"), data(EVENTS, passed(), [eventState("central:x100", { done: true })]))).toBe(false);
    // Entered by the student.
    const own = exam("2027-02-08", "X100", { id: "own:x100", source: "own" });
    const ownExam = allExams(data([own], passed()), "2026-10-18")[0]!;
    expect(doneInEarlierSemester(ownExam, data([own], passed()))).toBe(false);
    expect(doneInEarlierSemester(byId("central:x100"), data(EVENTS, passed()))).toBe(true);
  });
});
