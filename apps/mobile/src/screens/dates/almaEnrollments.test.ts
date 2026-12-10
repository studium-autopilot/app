import type { Exam, ExamOverview, ExamPeriod, StudyEvent } from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import type { EnrollmentCheck } from "../../state/connections";
import { almaBookmarked, almaExamState, almaLeftOver, almaRegisteredIn, examTarget, seasonTargets, type AlmaTarget } from "./almaEnrollments";

const ON = "2026-12-10";
const MAIN: ExamPeriod = { semester: "WS 2026/27", sitting: "main", start: "2027-01-25", end: "2027-02-20", estimated: false };
const RESIT: ExamPeriod = { semester: "WS 2026/27", sitting: "resit", start: "2027-03-29", end: "2027-04-10", estimated: false };

function entry(overrides: Partial<AlmaExamEntry> = {}): AlmaExamEntry {
  return { title: "B180-1 Jahresabschluss", moduleCode: "B180", status: "admitted", statusText: "zugelassen", semester: "WS 2026/27", dates: ["2027-01-30"], ...overrides };
}

function page(exams: AlmaExamEntry[], others: { title: string }[] = []): EnrollmentCheck {
  return { on: ON, state: "entries", semester: "WS 2026/27", exams, others };
}

const b180: AlmaTarget = { code: "B180", semester: "WS 2026/27", date: "2027-01-30", period: MAIN };

describe("almaExamState", () => {
  it("finds the exam's registration by its day, or by a day in its exam period while its date is to follow", () => {
    expect(almaExamState(b180, page([entry()]))).toEqual({ kind: "registered", on: ON });
    expect(almaExamState({ ...b180, date: null }, page([entry({ dates: ["2027-02-03"] })]))).toEqual({ kind: "registered", on: ON });
    expect(almaExamState(b180, page([entry({ status: "registered", statusText: "angemeldet" })]))?.kind).toBe("registered");
    expect(almaExamState(b180, page([entry({ status: "other", statusText: "nicht zugelassen" })]))).toEqual({ kind: "status", text: "nicht zugelassen", on: ON });
  });

  it("gives the Haupttermin's registration to no Nachholtermin, and says nothing then", () => {
    const resit: AlmaTarget = { code: "B180", semester: "WS 2026/27", date: "2027-04-01", period: RESIT };
    expect(almaExamState(resit, page([entry()]))).toBeNull();
    expect(almaExamState({ ...b180, date: "2027-01-30", period: null }, page([entry({ dates: [] })]))).toBeNull();
  });

  it("says 'not registered' only where every entry is another module's and no unit is of a kind the app doesn't know", () => {
    const b110: AlmaTarget = { code: "B110", semester: "WS 2026/27", date: "2027-02-06", period: MAIN };
    expect(almaExamState(b110, page([entry()]))).toEqual({ kind: "absent", on: ON });
    expect(almaExamState(b110, page([entry(), entry({ moduleCode: null, title: "Klausur ohne Code" })]))).toBeNull();
    expect(almaExamState(b110, page([entry()], [{ title: "Veranstaltung: Kolloquium" }]))).toBeNull();
    expect(almaExamState(b110, { on: ON, state: "none", semester: "WS 2026/27" })).toEqual({ kind: "absent", on: ON });
  });

  it("says nothing for another semester, an unknown page or none read", () => {
    expect(almaExamState({ ...b180, semester: "SS 2027" }, page([entry()]))).toBeNull();
    expect(almaExamState(b180, { on: ON, state: "unknown", semester: null })).toBeNull();
    expect(almaExamState(b180, { on: ON, state: "none", semester: null })).toBeNull();
    expect(almaExamState(b180, null)).toBeNull();
    expect(almaExamState(b180, page([entry({ semester: "WS 2025/26" })]))).toBeNull();
  });
});

describe("almaBookmarked", () => {
  const alma = { source: "alma", semester: "WS 2026/27" } as const;

  it("keeps an Alma course bookmarked once the student registered for an exam, while the page lists no other unit", () => {
    expect(almaBookmarked(alma, page([entry()]))).toBe(true);
    expect(almaBookmarked(alma, { on: ON, state: "none", semester: "WS 2026/27" })).toBe(true);
  });

  it("says nothing with a unit the app doesn't model, for another semester, another source, an unknown page or none read", () => {
    expect(almaBookmarked(alma, page([entry()], [{ title: "Veranstaltung: Kolloquium" }]))).toBe(false);
    expect(almaBookmarked(alma, page([], [{ title: "Veranstaltung: Kolloquium" }]))).toBe(false);
    expect(almaBookmarked({ ...alma, semester: "SS 2027" }, page([entry()]))).toBe(false);
    expect(almaBookmarked({ ...alma, source: "central" }, page([entry()]))).toBe(false);
    expect(almaBookmarked(alma, { on: ON, state: "unknown", semester: null })).toBe(false);
    expect(almaBookmarked(alma, null)).toBe(false);
  });
});

describe("almaRegisteredIn", () => {
  it("finds a module still without a date by a day of its entry in the period, never in the other sitting's", () => {
    const e230 = entry({ title: "E230-1 Makro II", moduleCode: "E230", dates: ["2027-02-10"] });
    expect(almaRegisteredIn("E230", MAIN, page([e230]))).toBe(true);
    expect(almaRegisteredIn("E230", RESIT, page([e230]))).toBe(false);
    expect(almaRegisteredIn("E230", MAIN, page([{ ...e230, status: "other", statusText: "abgemeldet" }]))).toBe(false);
    expect(almaRegisteredIn("E210", MAIN, page([e230]))).toBe(false);
  });
});

describe("almaLeftOver", () => {
  it("keeps what no exam of Prüfungen takes and every unit the app doesn't know, nothing else", () => {
    const other = entry({ title: "S220-1 Ökonometrie", moduleCode: "S220", dates: ["2027-02-12"] });
    const items = almaLeftOver([b180], page([entry(), other], [{ title: "Veranstaltung: Kolloquium" }]));
    expect(items).toEqual([
      { title: "S220-1 Ökonometrie", status: "zugelassen", date: "2027-02-12" },
      { title: "Veranstaltung: Kolloquium", status: null, date: null },
    ]);
    expect(almaLeftOver([b180], { on: ON, state: "unknown", semester: null })).toEqual([]);
  });
});

describe("seasonTargets", () => {
  const exam = (date: string, code: string, overrides: Partial<Exam> = {}): Exam => ({
    event: { id: `${code}-${date}`, title: code, start: date } as StudyEvent,
    moduleCode: code,
    date,
    sitting: "main",
    interimTest: false,
    estimated: false,
    done: false,
    open: true,
    ...overrides,
  });

  it("names every exam and every module still to be dated whose row shows Alma's state, no interim test, not the other sitting", () => {
    const overview = {
      periods: [{ period: MAIN, exams: [exam("2027-01-30", "B180"), exam("2027-01-15", "S100", { interimTest: true })], otherSitting: [exam("2027-04-01", "B180")], registration: null, due: [] }],
      dateToFollow: ["E230"],
      outsidePeriods: [exam("2026-12-18", "B290")],
      windows: [],
      registrationOf: {},
    } as unknown as ExamOverview;
    expect(seasonTargets(overview, [exam("2026-11-20", "B110")])).toEqual([
      { code: "B180", semester: "WS 2026/27", date: "2027-01-30", period: MAIN },
      { code: "E230", semester: "WS 2026/27", date: null, period: MAIN },
      { code: "B290", semester: "WS 2026/27", date: "2026-12-18", period: null },
      { code: "B110", semester: "WS 2026/27", date: "2026-11-20", period: null },
    ]);
    expect(examTarget(exam("2027-01-15", "S100", { interimTest: true }), MAIN)).toBeNull();
  });
});
