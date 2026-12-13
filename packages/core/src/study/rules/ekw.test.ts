/**
 * B.A. Empirische Kulturwissenschaft (PO 2025) as Hauptfach and Nebenfach of the Kombinationsstudiengang, with invented students: a
 * complete plan passes, a typical mistake fails, and each part's Fachgesamtnote is worked out by hand from its Besonderer Teil
 * (Hauptfach § 12, Nebenfach § 8). Neither part has an Orientierungsprüfung.
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-empirische-kulturwissenschaft-po2025.json";
import nfJson from "../../../data/catalogs/nf-empirische-kulturwissenschaft-po2025.json";
import type { ModuleState } from "../plan/status";
import { examProcedureOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({ code, status: "passed", ...(grade !== undefined ? { grade } : {}) });
const asAdditional = (states: readonly ModuleState[], code: string) => states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) => check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const summary = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01");

describe("B.A. Empirische Kulturwissenschaft Hauptfach, PO 2025", () => {
  const all = Array.from({ length: 11 }, (_, i) => `EKW-B ${i + 1}`);

  it("passes a complete plan: B 1 to B 9, the Transdisciplinary Course Program B 10 and the Abschlussmodul B 11", () => {
    const check = planCheck(hf, all.map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan that takes the Praktikum B 6 as a Zusatzleistung", () => {
    expect(failing(planCheck(hf, asAdditional(all.map(planned), "EKW-B 6"), [], "standard"))).toEqual([["pflicht", "under"]]);
  });

  it("weights the Abschlussmodul 20 % and the other graded modules 80 % by CP; B 6, B 9 and B 10 are ungraded (BT § 12)", () => {
    const grades: [string, number][] = [
      ["EKW-B 1", 2.0], ["EKW-B 2", 1.7], ["EKW-B 3", 2.3], ["EKW-B 4", 1.3], ["EKW-B 5", 2.0], ["EKW-B 7", 2.7], ["EKW-B 8", 1.0],
    ];
    const transcript = [
      ...grades.map(([code, grade]) => passed(code, grade)), passed("EKW-B 6"), passed("EKW-B 9"), passed("EKW-B 10"), passed("EKW-B 11", 1.3),
    ];
    // 6 · 2,0 + 9 · 1,7 + 15 · 2,3 + 9 · 1,3 + 12 · 2,0 + 6 · 2,7 + 12 · 1,0 = 125,7; 125,7 / 69 = 1,8217…
    // 0,8 · 1,8217… + 0,2 · 1,3 = 1,4573… + 0,26 = 1,7173…, cut to 1,71.
    expect(overallGrade(hf, transcript, "standard").grade).toBe(1.71);
  });

  it("has no Orientierungsprüfung and follows the KRPO", () => {
    expect(summary(hf, [passed("EKW-B 1", 2.0)]).orientation).toBeNull();
    expect(examProcedureOf("hf-empirische-kulturwissenschaft-po2025")?.id).toBe("krpo2021-uni");
  });
});

describe("B.A. Empirische Kulturwissenschaft Nebenfach, PO 2025", () => {
  const all = Array.from({ length: 6 }, (_, i) => `EKW-BN ${i + 1}`);

  it("passes a complete plan of its six modules, BN 6 with the 12 CP of the Berichtigung", () => {
    const check = planCheck(nf, all.map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks[0]).toMatchObject({ ects: 60 });
  });

  it("fails a plan that takes BN 6 as a Zusatzleistung, which the Besonderer Teil doesn't allow", () => {
    expect(failing(planCheck(nf, asAdditional(all.map(planned), "EKW-BN 6"), [], "standard"))).toEqual([["pflicht", "under"]]);
    expect(summary(nf, [{ ...passed("EKW-BN 6", 2.0), additional: true }])).toMatchObject({ additional: 12, additionalMax: 0 });
  });

  it("takes the CP-weighted mean of all graded modules (BT § 8)", () => {
    const grades: [string, number][] = [["EKW-BN 1", 2.0], ["EKW-BN 2", 2.0], ["EKW-BN 3", 2.3], ["EKW-BN 4", 1.3], ["EKW-BN 5", 1.0], ["EKW-BN 6", 3.0]];
    // 6 · 2,0 + 9 · 2,0 + 12 · 2,3 + 9 · 1,3 + 12 · 1,0 + 12 · 3,0 = 117,3; 117,3 / 60 = 1,955, cut to 1,95.
    expect(overallGrade(nf, grades.map(([code, grade]) => passed(code, grade)), "standard").grade).toBe(1.95);
  });

  it("has no Orientierungsprüfung and follows the KRPO", () => {
    expect(summary(nf, [passed("EKW-BN 1", 2.0)]).orientation).toBeNull();
    expect(examProcedureOf("nf-empirische-kulturwissenschaft-po2025")?.id).toBe("krpo2021-uni");
  });
});
