import { bundledCatalog, examsInChosenSitting, publishedCalendar, type ModuleState, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { almaRegistration, almaRegistrationDetail, registerPatch, withdrawPatch, type AlmaRegistration } from "./almaRegistration";

const TODAY = "2026-12-10";
const calendar = {
  ...publishedCalendar(),
  examPeriods: [
    { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false },
    { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true },
  ],
};

const exam = (patch: Partial<StudyEvent> = {}): StudyEvent =>
  ({
    id: "central:b180",
    source: "central",
    title: "Klausur B180 Jahresabschluss",
    category: "exam",
    start: "2027-01-30",
    moduleCode: "B180",
    optional: false,
    estimated: false,
    resit: false,
    interimTest: false,
    cancelled: false,
    ...patch,
  }) as StudyEvent;

const study = (modules: ModuleState[] = [], done: string[] = [], events: StudyEvent[] = []) =>
  ({
    catalog: bundledCatalog(),
    profile: { track: "open" },
    calendar,
    modules,
    events,
    eventStates: done.map((eventId) => ({ eventId, done: true, hidden: false, updatedAt: 0 })),
  }) as unknown as StudyData;

const b180 = (patch: Partial<ModuleState> = {}): ModuleState => ({ code: "B180", status: "running", ...patch });
const shown = (event: StudyEvent, modules: ModuleState[] = [], done: string[] = [], events: StudyEvent[] = []) =>
  almaRegistration(event, study(modules, done, events), TODAY);

describe("almaRegistration: when the exam's page offers the switch", () => {
  it("offers it on an exam of a module still ahead, off until the module is registered for this sitting", () => {
    expect(shown(exam(), [b180()])).toMatchObject({ code: "B180", sitting: "main", on: false, status: "running", withdrawBy: null });
    expect(shown(exam(), [])).toMatchObject({ on: false, status: "open" });
    expect(shown(exam(), [b180({ status: "registered" })])).toMatchObject({ on: true, status: "registered" });
    expect(shown(exam({ resit: true, start: "2027-04-01" }), [b180({ status: "registered" })])).toMatchObject({ sitting: "resit", on: false });
    expect(shown(exam({ resit: true, start: "2027-04-01" }), [b180({ status: "registered", examSitting: "resit" })])).toMatchObject({ on: true });
  });

  it("gives the last day to withdraw once registered: one working day before the Saturday's exam", () => {
    expect(shown(exam(), [b180({ status: "registered" })])?.withdrawBy).toBe("2027-01-29");
  });

  it("offers it on an estimated or unofficial date, without a withdrawal day for an estimated one", () => {
    expect(shown(exam({ estimated: true }), [b180({ status: "registered" })])).toMatchObject({ on: true, withdrawBy: null });
    expect(shown(exam({ unofficial: true }), [b180()])).toMatchObject({ on: false });
  });

  it("offers it for a failed module's retake in either sitting, but not after a failed third attempt", () => {
    expect(shown(exam(), [b180({ status: "failed", attempt: 2 })])).toMatchObject({ on: false, status: "failed" });
    expect(shown(exam({ resit: true, start: "2027-04-01" }), [b180({ status: "failed" })])).toMatchObject({ on: false, sitting: "resit" });
    expect(shown(exam(), [b180({ status: "failed", attempt: 3 })])).toBeNull();
  });

  it("leaves it out for a passed or recognised module, an interim test, an exam without a module and an exam period", () => {
    expect(shown(exam(), [b180({ status: "passed", grade: 2 })])).toBeNull();
    expect(shown(exam(), [b180({ status: "recognised" })])).toBeNull();
    expect(shown(exam({ interimTest: true, title: "Zwischentest 3 B180" }), [b180()])).toBeNull();
    expect(shown(exam({ moduleCode: undefined }))).toBeNull();
    expect(shown(exam({ title: "Klausurphase Haupttermin", start: "2027-01-29", end: "2027-02-13" }), [b180()])).toBeNull();
    expect(shown(exam({ category: "deadline" }), [b180()])).toBeNull();
  });

  it("leaves it out once the exam is written: its day passed or it is ticked Erledigt; on its day it still shows", () => {
    expect(shown(exam({ start: "2026-12-09" }), [b180()])).toBeNull();
    expect(shown(exam(), [b180()], ["central:b180"])).toBeNull();
    expect(shown(exam({ start: TODAY }), [b180()])).not.toBeNull();
  });

  it("says whether the module's Haupttermin exam is still ahead: not written, not ticked, not an interim test", () => {
    const resit = exam({ id: "central:b180-resit", resit: true, start: "2027-04-01" });
    const main = exam();
    expect(shown(resit, [b180()], [], [main, resit])?.mainExamAhead).toBe(true);
    expect(shown(resit, [b180()], [], [resit])?.mainExamAhead).toBe(false);
    expect(shown(resit, [b180()], ["central:b180"], [main, resit])?.mainExamAhead).toBe(false);
    expect(shown(resit, [b180()], [], [exam({ start: "2026-12-09" }), resit])?.mainExamAhead).toBe(false);
    expect(shown(resit, [b180()], [], [exam({ interimTest: true, title: "Zwischentest 3 B180" }), resit])?.mainExamAhead).toBe(false);
  });

  it("leaves out another cohort's exam of a module done in an earlier semester", () => {
    expect(shown(exam(), [b180({ status: "passed", plannedSemester: "WS 2025/26" })])).toBeNull();
  });
});

describe("registerPatch: switching on", () => {
  it("makes the module 'angemeldet' and keeps its attempt", () => {
    expect(registerPatch(b180(), "main")).toEqual({ status: "registered" });
    expect(registerPatch(undefined, "main")).toEqual({ status: "registered" });
    expect(registerPatch(b180({ status: "planned", attempt: 2 }), "main")).toEqual({ status: "registered" });
  });

  it("counts a failed module's registration as its next attempt", () => {
    expect(registerPatch(b180({ status: "failed" }), "main")).toEqual({ status: "registered", attempt: 2 });
    expect(registerPatch(b180({ status: "failed", attempt: 2 }), "main")).toEqual({ status: "registered", attempt: 3 });
  });

  it("makes a Nachholtermin the module's sitting, and the Haupttermin again when registering for it", () => {
    expect(registerPatch(b180({ status: "failed" }), "resit")).toEqual({ status: "registered", attempt: 2, examSitting: "resit" });
    const patch = registerPatch(b180({ status: "registered", examSitting: "resit" }), "main");
    expect(patch).toEqual({ status: "registered", examSitting: undefined });
    expect("examSitting" in patch).toBe(true);
  });
});

describe("withdrawPatch: switching off", () => {
  it("puts back exactly what the module was when the switch went on during this visit", () => {
    expect(withdrawPatch(b180({ status: "registered" }), { code: "B180", status: "open" }, true)).toEqual({ status: "open", attempt: undefined, examSitting: undefined });
    expect(withdrawPatch(b180({ status: "registered", attempt: 2 }), b180({ status: "failed", attempt: 1 }), true)).toEqual({ status: "failed", attempt: 1, examSitting: undefined });
    expect(withdrawPatch(b180({ status: "registered", examSitting: "resit" }), b180({ status: "registered" }), false)).toEqual({
      status: "registered",
      attempt: undefined,
      examSitting: undefined,
    });
    expect(withdrawPatch(b180({ status: "registered", examSitting: "resit" }), b180({ examSitting: "resit" }), true)).toEqual({
      status: "running",
      attempt: undefined,
      examSitting: "resit",
    });
  });

  it("without that: a first attempt runs, a later one goes back to the attempt that failed", () => {
    expect(withdrawPatch(b180({ status: "registered" }), undefined, true)).toEqual({ status: "running" });
    expect(withdrawPatch(b180({ status: "registered", attempt: 2 }), undefined, true)).toEqual({ status: "failed", attempt: 1 });
    expect(withdrawPatch(b180({ status: "registered", attempt: 3 }), undefined, false)).toEqual({ status: "failed", attempt: 2 });
  });

  it("without that, a Nachholtermin gives way to a Haupttermin exam still ahead, which it would hide, and stays once that has passed", () => {
    const cleared = withdrawPatch(b180({ status: "registered", attempt: 1, examSitting: "resit" }), undefined, true);
    expect(cleared).toEqual({ status: "running", examSitting: undefined });
    expect(cleared && "examSitting" in cleared).toBe(true);
    expect(withdrawPatch(b180({ status: "registered", attempt: 2, examSitting: "resit" }), undefined, true)).toEqual({
      status: "failed",
      attempt: 1,
      examSitting: undefined,
    });
    expect(withdrawPatch(b180({ status: "registered", attempt: 2, examSitting: "resit" }), undefined, false)).toEqual({ status: "failed", attempt: 1 });
    expect(withdrawPatch(b180({ status: "registered", examSitting: "resit" }), undefined, false)).toEqual({ status: "running" });
  });

  it("brings the Haupttermin exam back to Prüfungen after a Nachholtermin's switch went on and off in two visits (the edge demo's S100)", () => {
    const main = exam({ id: "central:b180", start: "2027-02-08" });
    const resit = exam({ id: "central:b180-resit", resit: true, start: "2027-03-31" });
    const events = [main, resit];
    const failed = b180({ status: "failed", attempt: 1 });
    const on = shown(resit, [failed], [], events);
    const registered = { ...failed, ...registerPatch(failed, "resit") };
    const later = shown(resit, [registered], [], events);
    expect(later).toMatchObject({ on: true, mainExamAhead: true });
    const withdrawn = { ...registered, ...withdrawPatch(registered, undefined, later?.mainExamAhead ?? false) };
    const listed = examsInChosenSitting(study([withdrawn], [], events) as never, TODAY).map((e) => e.event.id);
    expect(on?.on).toBe(false);
    expect(withdrawn).toMatchObject({ status: "failed", attempt: 1 });
    expect(listed).toContain("central:b180");
  });

  it("never changes a module that isn't registered: passed, failed and recognised stay, and so does their attempt", () => {
    for (const status of ["passed", "failed", "recognised", "running", "planned", "open"] as const) {
      expect(withdrawPatch(b180({ status, attempt: 2 }), undefined, true)).toBeNull();
      expect(withdrawPatch(b180({ status, attempt: 2 }), { code: "B180", status: "open" }, true)).toBeNull();
    }
    expect(withdrawPatch(undefined, undefined, true)).toBeNull();
  });

  it("round-trips a failed module's retake: on and off again leave it failed in its attempt", () => {
    const failed = b180({ status: "failed", attempt: 1 });
    const registered = { ...failed, ...registerPatch(failed, "main") };
    expect({ ...registered, ...withdrawPatch(registered, undefined, true) }).toEqual(failed);
  });
});

describe("almaRegistrationDetail", () => {
  const registration = (patch: Partial<AlmaRegistration>): AlmaRegistration => ({
    code: "B180",
    sitting: "main",
    on: false,
    status: "running",
    withdrawBy: null,
    mainExamAhead: true,
    ...patch,
  });

  it("says the last day to withdraw in Alma while registered, the other sitting registered for, else the module's status", () => {
    expect(almaRegistrationDetail(registration({ on: true, status: "registered", withdrawBy: "2027-01-29" }), TODAY)).toBe("Abmelden bis Fr 29.01.");
    expect(almaRegistrationDetail(registration({ on: true, status: "registered", withdrawBy: "2026-12-11" }), TODAY)).toBe("Abmelden bis morgen");
    expect(almaRegistrationDetail(registration({ on: true, status: "registered", withdrawBy: TODAY }), TODAY)).toBe("Abmelden bis heute");
    expect(almaRegistrationDetail(registration({ on: true, status: "registered" }), TODAY)).toBe("Modulstatus: angemeldet");
    expect(almaRegistrationDetail(registration({}), TODAY)).toBe("Modulstatus: läuft");
    expect(almaRegistrationDetail(registration({ status: "failed" }), TODAY)).toBe("Modulstatus: nicht bestanden");
    expect(almaRegistrationDetail(registration({ status: "registered", sitting: "resit" }), TODAY)).toBe("Angemeldet zum Haupttermin");
    expect(almaRegistrationDetail(registration({ status: "registered" }), TODAY)).toBe("Angemeldet zum Nachholtermin");
  });
});
