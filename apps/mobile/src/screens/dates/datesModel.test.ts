import { bundledCatalog, publishedCalendar, registrations, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examsModel, semesterRegistrations } from "./datesModel";

const exam = (id: string, start: string, moduleCode: string, resit = false): StudyEvent => ({
  id, source: "central", title: `Klausur ${moduleCode}`, category: "exam", start, moduleCode, optional: false, estimated: false, resit, interimTest: false, cancelled: false,
});

const study = (events: StudyEvent[], modules: StudyData["modules"] = [{ code: "B180", status: "passed", grade: 1.7 }]): StudyData => ({
  catalog: bundledCatalog(),
  calendar: { ...publishedCalendar(), examPeriods: [{ semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false }] },
  profile: { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [] },
  modules,
  events,
  eventStates: [],
  courses: [],
});

describe("examsModel", () => {
  it("lists a written exam of the running period in its card only, not again under Vergangen (bug: it showed twice)", () => {
    const model = examsModel(study([exam("dec", "2026-12-15", "S110"), exam("b180", "2027-01-30", "B180"), exam("b110", "2027-02-06", "B110")]), "2027-02-02");
    expect(model.overview.periods[0]?.exams.map((e) => e.event.id)).toEqual(["b180", "b110"]);
    expect(model.past.map((e) => e.event.id)).toEqual(["dec"]);
    expect(model.results.get("b180")).toBe("passed");
  });

  it("counts only the chosen sitting as written: the other's date passing is no exam, and the result stays on the real one", () => {
    const events = [exam("b110", "2027-02-06", "B110"), exam("b110-resit", "2027-03-25", "B110", true), exam("e101", "2027-02-10", "E101")];
    const modules: StudyData["modules"] = [
      { code: "B110", status: "passed", grade: 2.3 },
      { code: "E101", status: "registered", examSitting: "resit" },
    ];
    const model = examsModel(study(events, modules), "2027-03-28");
    expect(model.past.map((e) => e.event.id)).toEqual(["b110"]);
    expect(model.results.get("b110")).toBe("passed");
    expect(model.results.has("b110-resit")).toBe(false);
  });

  it("leaves out an exam of a module passed in an earlier semester once its date passes: no \"bestanden\" with the old grade", () => {
    const events = [exam("dec", "2026-12-15", "S110"), exam("b110", "2027-02-06", "B110"), exam("e101", "2027-02-10", "E101")];
    const modules: StudyData["modules"] = [
      { code: "B110", status: "passed", grade: 2.3, plannedSemester: "WS 2025/26" },
      { code: "E101", status: "passed", grade: 1.7, plannedSemester: "WS 2025/26" },
      { code: "S110", status: "passed", grade: 2.0, plannedSemester: "WS 2025/26" },
    ];
    const during = examsModel(study(events, modules), "2027-02-08");
    expect(during.overview.periods[0]?.exams.map((e) => e.event.id)).toEqual([]);
    const after = examsModel(study(events, modules), "2027-02-20");
    expect(after.past.map((e) => e.event.id)).toEqual([]);
    expect([...after.results.keys()]).toEqual([]);
  });

  it("dates the retake of a module failed at its first attempt this semester, two semesters after the period's (BRPO § 26 Abs. 2)", () => {
    const events = [exam("b110", "2027-02-06", "B110"), exam("e101", "2027-02-10", "E101")];
    const modules: StudyData["modules"] = [
      { code: "B110", status: "failed" },
      { code: "E101", status: "failed", attempt: 2 },
    ];
    const model = examsModel(study(events, modules), "2027-03-28");
    expect(model.procedure?.id).toBe("brpo2021");
    expect([...model.retakeBy]).toEqual([["B110", "WS 2027/28"]]);
  });
});

describe("semesterRegistrations", () => {
  const TODAY = "2026-11-16";
  const BASE = { optional: false, estimated: false, resit: false, interimTest: false, cancelled: false } as const;
  /** The sign-up window of an ILIAS group the student is in, as `iliasDateEvents` makes it. */
  const iliasGroup = (ref: string, title: string, moduleCode: string, window: { from?: string; until?: string }): StudyEvent => ({
    ...BASE, id: `ilias:grp/${ref}/registration`, source: "ilias", title, category: "ilias", topic: "ilias", start: window.from ?? (window.until as string),
    moduleCode, registration: { kind: "course", ...window, registered: true },
  });
  const ownGroup = iliasGroup("5310162", "Tutorium Gruppe 2", "S100", { from: "2026-10-14" });
  // An ILIAS group whose window is also Alma's window of the course: one row of two entries (`registrations`' merge).
  const almaGroup = iliasGroup("5400001", "Tutorium Mikroökonomik", "B110", { from: "2026-11-02", until: "2026-11-20" });
  const almaWindow: StudyEvent = {
    ...BASE, id: "course:WS 2026/27|B110|tutorial|tutorium mikrookonomik", source: "central", title: "Tutorium Mikroökonomik", category: "deadline",
    start: "2026-11-02", end: "2026-11-20", moduleCode: "B110", place: "Alma", registration: { kind: "course", from: "2026-11-02", until: "2026-11-20" },
    course: { semester: "WS 2026/27", kind: "tutorial" }, enrollsIn: { semester: "WS 2026/27", title: "Tutorium Mikroökonomik" },
  };
  // A window the student ticked off ("Erledigt").
  const seminar: StudyEvent = {
    ...BASE, id: "central:belegfrist-sprachkurs", source: "central", title: "Belegfrist Sprachkurs", category: "deadline", start: "2026-11-09", end: "2026-11-23",
    place: "Alma", registration: { kind: "course", from: "2026-11-09", until: "2026-11-23" },
  };
  const data: StudyData = {
    ...study([ownGroup, almaGroup, seminar]),
    courseWindows: [almaWindow],
    eventStates: [{ eventId: seminar.id, done: true, hidden: false, updatedAt: 1 }],
  };

  it("leaves out the window of the student's own ILIAS group, which ILIAS shows its members only (bug: one tutorial group of several stood under offen)", () => {
    const list = semesterRegistrations(data, TODAY);
    expect(list.map((r) => r.event.title)).not.toContain("Tutorium Gruppe 2");
  });

  it("keeps an ILIAS group's window merged with Alma's window of the course, and a window the student ticked off, both as angemeldet", () => {
    const list = semesterRegistrations(data, TODAY);
    expect(list.map((r) => [[...r.eventIds].sort().join(" + "), r.registered])).toEqual([
      [`${almaWindow.id} + ${almaGroup.id}`, true],
      [seminar.id, true],
    ]);
  });

  it("leaves the window in core's rows, which the reminders and the enrolment state read", () => {
    const all = registrations(data, TODAY, { horizon: "2027-03-31" });
    expect(all.some((r) => r.eventIds.includes(ownGroup.id) && r.registered)).toBe(true);
  });
});
