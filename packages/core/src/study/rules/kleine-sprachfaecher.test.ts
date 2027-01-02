/**
 * The small language subjects with invented students: Hauptfach Deutsch als Zweitsprache, M.A. Interkulturelle
 * Deutsch-Französische Studien and the Nebenfächer African Literary and Cultural Studies, Indologie (PO 2012 and 2023), Judaistik
 * and Skandinavistik mit Schwerpunkt Mediävistik. A complete plan passes, a typical mistake fails, each Fachnote by hand.
 */
import { describe, expect, it } from "vitest";
import dazJson from "../../../data/catalogs/hf-deutsch-als-zweitsprache-po2022.json";
import eifaJson from "../../../data/catalogs/ma-interkulturelle-deutsch-franzoesische-studien-po2022.json";
import alcsJson from "../../../data/catalogs/nf-african-literary-and-cultural-studies-po2024.json";
import ind12Json from "../../../data/catalogs/nf-indologie-po2012.json";
import ind23Json from "../../../data/catalogs/nf-indologie-po2023.json";
import judJson from "../../../data/catalogs/nf-judaistik-po2022.json";
import skaJson from "../../../data/catalogs/nf-skandinavistik-mediaevistik-po2018.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { moduleProcedureOf } from "../regulations/partRules";
import { studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const daz = dazJson as unknown as ProgrammeCatalog;
const eifa = eifaJson as unknown as ProgrammeCatalog;
const alcs = alcsJson as unknown as ProgrammeCatalog;
const ind12 = ind12Json as unknown as ProgrammeCatalog;
const ind23 = ind23Json as unknown as ProgrammeCatalog;
const jud = judJson as unknown as ProgrammeCatalog;
const ska = skaJson as unknown as ProgrammeCatalog;

const planned = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
/** Passed modules with their grades; `null` is an ungraded one. */
const passed = (grades: Readonly<Record<string, number | null>>): ModuleState[] =>
  Object.entries(grades).map(([code, grade]) => ({ code, status: "passed", ...(grade === null ? {} : { grade }) }));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);

const numbered = (prefix: string, numbers: readonly string[]) => numbers.map((n) => `${prefix}${n}`);
const orientation = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01")
    .orientation;

describe("Hauptfach Deutsch als Zweitsprache", () => {
  const all = Array.from({ length: 14 }, (_, n) => `DaZ-BA-${String(n + 1).padStart(2, "0")}`);

  it("passes its fourteen modules, 120 CP", () => {
    const check = planCheck(daz, planned(all), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(total(check)).toBe(120);
  });

  it("counts the thesis 20 % and DaZ-BA-05, -06, -07 and -13 double, and leaves DaZ-BA-08 out (BT § 12)", () => {
    const grades = [2.0, 1.3, 1.7, 2.3, 1.3, 2.0, 1.7, 4.0, null, 1.0, null, 3.0, 1.0, 1.7];
    const transcript = passed(Object.fromEntries(all.map((code, n) => [code, grades[n] ?? null])));
    // Once: 6 · (2,0 + 1,7 + 2,3 + 1,0 + 3,0) + 9 · 1,3 = 71,7 for 39 CP; double: 2 · (6 · 1,3 + 9 · 2,0 + 6 · 1,7 + 24 · 1,0) = 120
    // for 90; 191,7 / 129 = 1,4860…; 0,2 · 1,7 + 0,8 · 1,4860… = 1,5288…, cut to 1,52.
    expect(overallGrade(daz, transcript, "standard").grade).toBe(1.52);
  });

  it("weighs 99 : 60 with a Nebenfach like every Hauptfach of 120 CP (KRPO § 35 Abs. 2)", () => {
    const degree = catalogOf({
      programme: "hf-deutsch-als-zweitsprache-po2022",
      parts: ["hf-deutsch-als-zweitsprache-po2022", "nf-judaistik-po2022"],
    });
    expect(degree.rules.standard?.totalEcts).toBe(180);
    // (99 · 1,3 + 60 · 3,0) / 159 = 308,7 / 159 = 1,9415…, cut to 1,9 (120 : 60 would give 1,8).
    expect(overallGrade(degree, passed({ "DaZ-BA-14": 1.3, "BN-Jud 1": 3.0 }), "standard").grade).toBe(1.9);
  });
});

describe("M.A. Interkulturelle Deutsch-Französische Studien", () => {
  const all = [
    ...numbered("EIFA-AIX-", ["1", "2", "3", "4", "5", "6", "7", "8"]),
    ...numbered("EIFA-TÜ-", ["1", "2", "3", "4", "5", "6"]),
  ];

  it("passes the year in Aix-en-Provence and the year in Tübingen, 120 CP", () => {
    const check = planCheck(eifa, planned(all), [], "standard");
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(120);
  });

  it("weighs the Abschlussmodul 60 % and the rest 40 % by CP (BT § 9)", () => {
    const transcript = passed({ "EIFA-AIX-1": 2.0, "EIFA-AIX-5": 1.0, "EIFA-TÜ-1": 1.7, "EIFA-TÜ-6": 1.0 });
    // 0,6 · 1,0 + 0,4 · (6 · 2,0 + 12 · 1,0 + 6 · 1,7) / 24 = 0,6 + 0,4 · 1,425 = 1,17.
    expect(overallGrade(eifa, transcript, "standard").grade).toBe(1.17);
  });
});

describe("Nebenfach African Literary and Cultural Studies", () => {
  it("passes with one of each pair, 60 CP, and averages without the language module (BT § 11)", () => {
    const codes = ["ALCS-01", "ALCS-02", "ALCS-03B", "ALCS-04", "ALCS-05A", "ALCS-06"];
    const check = planCheck(alcs, planned(codes), [], "standard");
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(60);
    const pair = planned([...codes.filter((code) => code !== "ALCS-05A"), "ALCS-03A"]);
    expect(failing(planCheck(alcs, pair, [], "standard"))).toContain("focus");
    const transcript = passed({ "ALCS-01": 2.0, "ALCS-02": null, "ALCS-03B": 1.3, "ALCS-06": 1.7 });
    // (12 · 2,0 + 9 · 1,3 + 9 · 1,7) / 30 = 51 / 30 = 1,7.
    expect(overallGrade(alcs, transcript, "standard").grade).toBe(1.7);
  });
});

describe("Nebenfach Indologie", () => {
  it("passes each choice of languages of PO 2023 with its own subject modules, 60 CP", () => {
    for (const { id } of ind23.tracks) {
      const rules = ind23.rules[id];
      const codes = rules?.blocks.flatMap(({ pool }) => (pool.kind === "modules" ? pool.codes : [])) ?? [];
      const check = planCheck(ind23, planned(codes), [], id);
      expect(failing(check), id).toEqual([]);
      expect(total(check), id).toBe(60);
    }
  });

  it("averages the graded modules by CP under both ordinances", () => {
    // (9 · 1,3 + 6 · 2,0) / 15 = 23,7 / 15 = 1,58.
    expect(overallGrade(ind23, passed({ "IND-NF-03": 1.3, "IND-NF-16": 2.0 }), "sanskrit").grade).toBe(1.58);
    const old = passed({ "INDBN 01": 1.0, "INDBN 02": 2.0, "INDBN 04": 1.3 });
    // (3 · 1,0 + 15 · 2,0 + 15 · 1,3) / 33 = 52,5 / 33 = 1,5909…, cut to 1,59.
    expect(overallGrade(ind12, old, "standard").grade).toBe(1.59);
  });

  it("wants INDBN 01 and 02 as PO 2012's Orientierungsprüfung, which ends in autumn 2029", () => {
    expect(orientation(ind12, passed({ "INDBN 01": 1.0 }))).toMatchObject({ ects: 3, required: 18, met: false });
    expect(orientation(ind12, passed({ "INDBN 01": 1.0, "INDBN 02": 2.0 }))).toMatchObject({ met: true });
    expect(orientation(ind23, [])).toBeNull();
    expect(studyRulesOf("nf-indologie-po2012")?.po.until).toBe("2029-09-30");
  });
});

describe("Nebenfach Judaistik", () => {
  it("passes its seven modules, 60 CP, all graded by CP", () => {
    const all = numbered("BN-Jud ", ["1", "2", "3", "4", "5", "6", "7"]);
    expect(total(planCheck(jud, planned(all), [], "standard"))).toBe(60);
    expect(planCheck(jud, planned(all), [], "standard").ok).toBe(true);
    // (12 · 1,3 + 6 · 2,7) / 18 = 31,8 / 18 = 1,7666…, cut to 1,76.
    expect(overallGrade(jud, passed({ "BN-Jud 1": 1.3, "BN-Jud 7": 2.7 }), "standard").grade).toBe(1.76);
  });
});

describe("Nebenfach Skandinavistik mit Schwerpunkt Mediävistik", () => {
  const first = numbered("SKA-BA-", ["01", "02", "03", "04", "05"]);

  it("passes with one of the two Vertiefungen, 60 CP, and fails without either", () => {
    const check = planCheck(ska, planned([...first, "SKA-BA-06-B"]), [], "standard");
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(60);
    expect(failing(planCheck(ska, planned(first), [], "standard"))).toEqual(["specialisation"]);
  });

  it("has SKA-BA-01, ungraded, as its Orientierungsprüfung", () => {
    const transcript = passed({ "SKA-BA-01": null, "SKA-BA-02": 1.7, "SKA-BA-06-A": 1.0 });
    expect(orientation(ska, transcript)).toMatchObject({ ects: 9, required: 9, met: true });
    // (12 · 1,7 + 9 · 1,0) / 21 = 29,4 / 21 = 1,4.
    expect(overallGrade(ska, transcript, "standard").grade).toBe(1.4);
  });
});

describe("the Orientierungsprüfung's single retake", () => {
  it("holds for its own modules, every other exam keeps two", () => {
    const attempts = (catalog: typeof ska, code: string) => {
      const retake = moduleProcedureOf(catalog, code)?.retake;
      return [retake?.maxAttempts, retake?.withinSemesters];
    };
    for (const code of ["INDBN 01", "INDBN 02"]) expect(attempts(ind12, code), code).toEqual([2, [1]]);
    expect(attempts(ska, "SKA-BA-01")).toEqual([2, [1]]);
    for (const [catalog, code] of [
      [ind12, "INDBN 03"],
      [ska, "SKA-BA-02"],
    ] as const)
      expect(attempts(catalog, code), code).toEqual([3, [2, 2]]);
  });
});
