import { bundledCatalog, examOverview, type ExamPeriod } from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import type { EnrollmentCheck } from "../../state/connections";
import { almaExamState, almaLeftOver, almaModuleState, shownExams, type AlmaTarget } from "./almaEnrollments";
import { examOn, registrationStudy, running, withPage } from "./testing/registrationStudy";

const ON = "2026-12-10";
const MAIN: ExamPeriod = {
  semester: "WS 2026/27",
  sitting: "main",
  start: "2027-01-25",
  end: "2027-02-20",
  estimated: false,
};
const RESIT: ExamPeriod = {
  semester: "WS 2026/27",
  sitting: "resit",
  start: "2027-03-29",
  end: "2027-04-10",
  estimated: false,
};

const entry = (overrides: Partial<AlmaExamEntry> = {}): AlmaExamEntry => ({
  title: "B180-1 Jahresabschluss",
  moduleCode: "B180",
  status: "admitted",
  statusText: "zugelassen",
  semester: "WS 2026/27",
  dates: ["2027-01-30"],
  ...overrides,
});
const page = (exams: AlmaExamEntry[], others: { title: string }[] = []): EnrollmentCheck => ({
  on: ON,
  state: "entries",
  semester: "WS 2026/27",
  exams,
  others,
});
const ecoba = bundledCatalog();
/** B180 still without a date. */
const b180: AlmaTarget = { code: "B180", semester: "WS 2026/27", period: MAIN };
/** What Prüfungen leaves over of a page, with the central data's exams on their days. */
const leftOver = (check: EnrollmentCheck, central: readonly (readonly [string, string])[], catalog = ecoba) => {
  const exams = central.map(([code, day]) => examOn(code, day));
  const study = registrationStudy(
    central.map(([code]) => running(code)),
    exams,
    { catalog },
  );
  return almaLeftOver(shownExams(examOverview(withPage(study, check), ON), []), check);
};

describe("almaEnrollments", () => {
  it("says how Alma lists a module without an exam date this semester, whatever day it names", () => {
    const state = (exams: AlmaExamEntry[]) => almaModuleState("B180", page(exams), ecoba, ON);
    expect(state([])).toBeNull();
    expect(state([entry({ dates: [] })])).toEqual({ kind: "registered", on: ON });
    const refused = entry({ status: "other", statusText: "nicht zugelassen", dates: [] });
    expect(state([refused])).toEqual({ kind: "status", text: "nicht zugelassen", on: ON });
    expect(state([entry({ semester: "SS 2026" })])).toBeNull();
  });

  it("matches a module without a date by its period, isolates sittings, and ignores other semesters or unknown pages", () => {
    expect(almaExamState(b180, page([entry()]), ecoba)).toEqual({ kind: "registered", on: ON });
    expect(almaExamState(b180, page([entry({ status: "other", statusText: "nicht zugelassen" })]), ecoba)).toEqual({
      kind: "status",
      text: "nicht zugelassen",
      on: ON,
    });
    expect(almaExamState({ ...b180, period: RESIT }, page([entry()]), ecoba)).toBeNull();
    expect(almaExamState({ ...b180, semester: "SS 2027" }, page([entry()]), ecoba)).toBeNull();
    expect(almaExamState(b180, { on: ON, state: "unknown", semester: null }, ecoba)).toBeNull();
    // Refused once and registered anew: the registration counts.
    const refused = entry({ status: "other", statusText: "nicht zugelassen" });
    expect(almaExamState(b180, page([refused, entry()]), ecoba)?.kind).toBe("registered");
  });

  it("reports absent only when Alma returned no unrecognised entries or other units", () => {
    const b110: AlmaTarget = { code: "B110", semester: "WS 2026/27", period: MAIN };
    expect(almaExamState(b110, page([entry()]), ecoba)).toEqual({ kind: "absent", on: ON });
    expect(almaExamState(b110, { on: ON, state: "none", semester: "WS 2026/27" }, ecoba)).toEqual({
      kind: "absent",
      on: ON,
    });
    expect(
      almaExamState(b110, page([entry(), entry({ moduleCode: null, title: "Klausur ohne Code" })]), ecoba),
    ).toBeNull();
    expect(almaExamState(b110, page([entry()], [{ title: "Veranstaltung: Kolloquium" }]), ecoba)).toBeNull();
  });

  it("reads an entry's module with the student's catalog: generic codes, printed codes and codes behind a room", () => {
    const chemie = bundledCatalog("bsc-chemie-po2025");
    const oc1: AlmaTarget = { code: "OC1", semester: "WS 2026/27", period: MAIN };
    const ac1: AlmaTarget = { code: "AC1", semester: "WS 2026/27", period: MAIN };
    // OC1's form counts only among the student's own codes, so the reader found none; C102 is a room in a WiWi code's form.
    const organic = entry({ title: "OC1 Organische Chemie I", moduleCode: null, dates: ["2027-02-03"] });
    const roomed = entry({ title: "OC1 Organische Chemie I (Raum C102)", moduleCode: "C102", dates: ["2027-02-03"] });
    expect(almaExamState(oc1, page([organic]), chemie)).toEqual({ kind: "registered", on: ON });
    expect(almaExamState(oc1, page([roomed]), chemie)).toEqual({ kind: "registered", on: ON });
    expect(almaExamState(ac1, page([organic]), chemie)).toEqual({ kind: "absent", on: ON });
    expect(leftOver(page([organic]), [["OC1", "2027-02-03"]], chemie)).toEqual([]);

    const pir = bundledCatalog("ma-peace-research-and-international-relations-po2024");
    const m13: AlmaTarget = { code: "PIR-M13", semester: "WS 2026/27", period: MAIN };
    const peace = entry({ title: "M13 Peace Education", moduleCode: null, dates: ["2027-02-05"] });
    expect(almaExamState(m13, page([peace]), pir)).toEqual({ kind: "registered", on: ON });
    expect(leftOver(page([peace]), [["PIR-M13", "2027-02-05"]], pir)).toEqual([]);
  });

  it("says a refusal at the exam's row also on a page that names no semester, and as an item where no row can", () => {
    const refused = entry({ status: "other", statusText: "nicht zugelassen" });
    const check = { ...page([refused]), semester: null };
    expect(almaExamState(b180, check, ecoba)).toEqual({ kind: "status", text: "nicht zugelassen", on: ON });
    expect(leftOver(check, [["B180", "2027-01-30"]])).toEqual([]);
    expect(almaModuleState("B180", check, ecoba, ON)).toMatchObject({ text: "nicht zugelassen" });
    // Registered anew after a withdrawal: the registration counts.
    expect(almaModuleState("B180", page([refused, entry()]), ecoba, ON)?.kind).toBe("registered");
    // B180 still waits for its date: its row under "Termin folgt" names no refusal.
    const study = registrationStudy([running("B180")], []);
    const overview = examOverview(study, ON);
    expect(overview.undated).toContain("B180");
    expect(almaLeftOver(shownExams(overview, []), page([refused]))).toHaveLength(1);
  });

  it("preserves unmatched Alma exams and unknown units in almaLeftOver", () => {
    const other = entry({ title: "S220-1 Ökonometrie", moduleCode: "S220", dates: ["2027-02-12", "2027-02-19"] });
    expect(
      leftOver(page([entry(), other], [{ title: "Veranstaltung: Kolloquium" }]), [["B180", "2027-01-30"]]),
    ).toEqual([
      { title: "S220-1 Ökonometrie", status: "zugelassen", dates: ["2027-02-12", "2027-02-19"] },
      { title: "Veranstaltung: Kolloquium", status: null, dates: [] },
    ]);
  });
});
