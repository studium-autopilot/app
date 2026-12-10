import type { ExamPeriod } from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import type { EnrollmentCheck } from "../../state/connections";
import { almaExamState, almaLeftOver, almaRegisteredIn, type AlmaTarget } from "./almaEnrollments";

const ON = "2026-12-10";
const MAIN: ExamPeriod = { semester: "WS 2026/27", sitting: "main", start: "2027-01-25", end: "2027-02-20", estimated: false };
const RESIT: ExamPeriod = { semester: "WS 2026/27", sitting: "resit", start: "2027-03-29", end: "2027-04-10", estimated: false };

const entry = (overrides: Partial<AlmaExamEntry> = {}): AlmaExamEntry => ({
  title: "B180-1 Jahresabschluss", moduleCode: "B180", status: "admitted", statusText: "zugelassen", semester: "WS 2026/27", dates: ["2027-01-30"], ...overrides,
});
const page = (exams: AlmaExamEntry[], others: { title: string }[] = []): EnrollmentCheck => ({
  on: ON, state: "entries", semester: "WS 2026/27", exams, others,
});
const b180: AlmaTarget = { code: "B180", semester: "WS 2026/27", date: "2027-01-30", period: MAIN };

describe("almaEnrollments", () => {
  it("matches registration by day or period, isolates sittings, and ignores other semesters or unknown pages", () => {
    expect(almaExamState(b180, page([entry()]))).toEqual({ kind: "registered", on: ON });
    expect(almaExamState(b180, page([entry({ status: "other", statusText: "nicht zugelassen" })]))).toEqual({ kind: "status", text: "nicht zugelassen", on: ON });
    expect(almaExamState({ ...b180, date: "2027-04-01", period: RESIT }, page([entry()]))).toBeNull();
    expect(almaExamState({ ...b180, semester: "SS 2027" }, page([entry()]))).toBeNull();
    expect(almaExamState(b180, { on: ON, state: "unknown", semester: null })).toBeNull();
    expect(almaRegisteredIn("B180", MAIN, page([entry()]))).toBe(true);
    expect(almaRegisteredIn("B180", RESIT, page([entry()]))).toBe(false);
  });

  it("reports absent only when Alma returned no unrecognised entries or other units", () => {
    const b110: AlmaTarget = { code: "B110", semester: "WS 2026/27", date: "2027-02-06", period: MAIN };
    expect(almaExamState(b110, page([entry()]))).toEqual({ kind: "absent", on: ON });
    expect(almaExamState(b110, { on: ON, state: "none", semester: "WS 2026/27" })).toEqual({ kind: "absent", on: ON });
    expect(almaExamState(b110, page([entry(), entry({ moduleCode: null, title: "Klausur ohne Code" })]))).toBeNull();
    expect(almaExamState(b110, page([entry()], [{ title: "Veranstaltung: Kolloquium" }]))).toBeNull();
  });

  it("preserves unmatched Alma exams and unknown units in almaLeftOver", () => {
    const other = entry({ title: "S220-1 Ökonometrie", moduleCode: "S220", dates: ["2027-02-12"] });
    expect(almaLeftOver([b180], page([entry(), other], [{ title: "Veranstaltung: Kolloquium" }]))).toEqual([
      { title: "S220-1 Ökonometrie", status: "zugelassen", date: "2027-02-12" },
      { title: "Veranstaltung: Kolloquium", status: null, date: null },
    ]);
  });
});
