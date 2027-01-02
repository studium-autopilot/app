import {
  bundledCatalog,
  examsInChosenSitting,
  publishedCalendar,
  type ModuleState,
  type ProgrammeCatalog,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { almaRegistration, registerPatch, withdrawPatch } from "./almaRegistration";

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
    title: "Klausur B180",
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

const study = (modules: ModuleState[] = [], events: StudyEvent[] = []) =>
  ({
    catalog: bundledCatalog(),
    profile: { track: "open", studyStart: "WS 2026/27", leaveSemesters: [] },
    calendar,
    modules,
    events,
    eventStates: [],
  }) as unknown as StudyData;

const b180 = (patch: Partial<ModuleState> = {}): ModuleState => ({ code: "B180", status: "running", ...patch });

describe("almaRegistration state transitions", () => {
  it("computes withdrawal deadline and refuses registration for passed, interim-test or 3rd-failed modules", () => {
    expect(almaRegistration(exam(), study([b180({ status: "registered" })]), TODAY)?.withdrawBy).toEqual({
      day: "2027-01-29",
    });
    expect(
      almaRegistration(exam({ estimated: true }), study([b180({ status: "registered" })]), TODAY)?.withdrawBy,
    ).toBeNull();
    expect(almaRegistration(exam(), study([b180({ status: "passed", grade: 2 })]), TODAY)).toBeNull();
    expect(almaRegistration(exam(), study([b180({ status: "failed", attempt: 3 })]), TODAY)).toBeNull();
    expect(almaRegistration(exam({ interimTest: true }), study([b180()]), TODAY)).toBeNull();
  });

  it("increments failed retake attempts on registerPatch and restores them on withdrawPatch", () => {
    expect(registerPatch(b180({ status: "failed" }), "main")).toEqual({ status: "registered", attempt: 2 });
    expect(registerPatch(b180({ status: "failed", attempt: 2 }), "main")).toEqual({ status: "registered", attempt: 3 });
    const failed = b180({ status: "failed", attempt: 1 });
    const registered = { ...failed, ...registerPatch(failed, "main") };
    expect({ ...registered, ...withdrawPatch(registered, undefined, true) }).toEqual(failed);
    for (const status of ["passed", "failed", "recognised", "running", "planned", "open"] as const) {
      expect(withdrawPatch(b180({ status, attempt: 2 }), undefined, true)).toBeNull();
    }
  });

  it("restores the Haupttermin exam when a Nachholtermin registration is withdrawn while Haupttermin is still ahead", () => {
    const main = exam({ id: "central:b180", start: "2027-02-08" });
    const resit = exam({ id: "central:b180-resit", resit: true, start: "2027-03-31" });
    const failed = b180({ status: "failed", attempt: 1 });
    const registered = { ...failed, ...registerPatch(failed, "resit") };
    const state = almaRegistration(resit, study([registered], [main, resit]), TODAY);
    const withdrawn = { ...registered, ...withdrawPatch(registered, undefined, state?.mainExamAhead ?? false) };
    expect(withdrawn).toMatchObject({ status: "failed", attempt: 1 });
    expect(examsInChosenSitting(study([withdrawn], [main, resit]) as never, TODAY).map((e) => e.event.id)).toContain(
      "central:b180",
    );
  });
});

describe("almaRegistration in a degree made of parts", () => {
  // An invented degree of EcoBA (BRPO 2021, three attempts) and the B.A. Computerlinguistik (its AT 2014, two).
  const ecoba = bundledCatalog("ecoba-po2023");
  const cl = bundledCatalog("ba-computerlinguistik-po2014");
  const degree = (major: ProgrammeCatalog, minor: ProgrammeCatalog): ProgrammeCatalog => ({
    ...ecoba,
    id: `krpo2021:${major.id}+${minor.id}`,
    modules: [...major.modules, ...minor.modules],
    composition: {
      frame: "krpo2021",
      parts: [
        { id: major.id, role: "major", name: "Hauptfach", department: "test" },
        { id: minor.id, role: "minor", name: "Nebenfach", department: "test" },
      ],
      missing: [],
    },
  });
  const secondFailed = (catalog: ProgrammeCatalog, code: string) =>
    almaRegistration(
      exam({ id: `central:${code}`, title: `Klausur ${code}`, moduleCode: code }),
      { ...study([{ code, status: "failed", attempt: 2 }]), catalog },
      TODAY,
    );

  it("offers a retake only while the module's own part's rules leave an attempt, whichever part comes first", () => {
    expect(secondFailed(degree(cl, ecoba), "B110")).toMatchObject({ code: "B110", on: false, status: "failed" });
    expect(secondFailed(degree(ecoba, cl), "ISCL-BA-01")).toBeNull();
    expect(secondFailed(cl, "ISCL-BA-01")).toBeNull();
  });
});
