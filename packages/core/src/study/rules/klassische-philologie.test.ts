/**
 * Griechisch and Latein as Hauptfach and Nebenfach (PO 2020) and the B.Ed. Griechisch (PO 2015) with invented students: a
 * complete plan passes, a typical mistake fails, the two languages side by side share one Einführungsmodul, and each Fachnote
 * and a degree's Gesamtnote are worked out by hand.
 */
import { describe, expect, it } from "vitest";
import hfGriJson from "../../../data/catalogs/hf-griechisch-po2020.json";
import nfGriJson from "../../../data/catalogs/nf-griechisch-po2020.json";
import hfLatJson from "../../../data/catalogs/hf-latein-po2020.json";
import nfLatJson from "../../../data/catalogs/nf-latein-po2020.json";
import bedGriJson from "../../../data/catalogs/bed-griechisch-po2015.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { studyRulesOf } from "../regulations/registry";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hfGri = hfGriJson as unknown as ProgrammeCatalog;
const nfGri = nfGriJson as unknown as ProgrammeCatalog;
const hfLat = hfLatJson as unknown as ProgrammeCatalog;
const nfLat = nfLatJson as unknown as ProgrammeCatalog;
const bedGri = bedGriJson as unknown as ProgrammeCatalog;

const planned = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
/** Passed modules with their grades; `null` is an ungraded one. */
const passed = (grades: Readonly<Record<string, number | null>>): ModuleState[] =>
  Object.entries(grades).map(([code, grade]) => ({ code, status: "passed", ...(grade === null ? {} : { grade }) }));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);
const own = (block: string, ects: number): OwnCourse => ({
  id: block,
  title: "Erfundener Kurs",
  ects,
  passed: true,
  block,
});

const INTRODUCTION = "GRI-LAT-BA-01";
const IMPORTS = ["GRI-LAT-BA-08", "GRI-LAT-BA-10"];
const gri = (...numbers: string[]) => numbers.map((n) => `GRI-BA-${n}`);
const lat = (...numbers: string[]) => numbers.map((n) => `LAT-BA-${n}`);
const greekMajor = [INTRODUCTION, "GRI-LAT-BA-03", ...gri("04", "05", "06", "07", "11", "15"), ...IMPORTS];
const latinMajor = [INTRODUCTION, "GRI-LAT-BA-02", ...lat("04", "05", "06", "07", "11", "15"), ...IMPORTS];
const greekMinor = ["GRI-BA-12", ...gri("04", "06", "07", "11a")];
const latinMinor = ["LAT-BA-13", ...lat("04", "06", "07", "12")];
const keySkills = own("keySkills", 21);

describe("B.A. Griechisch and Latein, PO 2020", () => {
  it("passes the Hauptfach with two of the three Importmodule, 120 CP, and fails with one", () => {
    for (const [catalog, modules] of [
      [hfGri, greekMajor],
      [hfLat, latinMajor],
    ] as const) {
      const check = planCheck(catalog, planned(modules), [keySkills], "standard");
      expect(failing(check), catalog.id).toEqual([]);
      expect(total(check)).toBe(120);
      const one = planned(modules.filter((code) => code !== "GRI-LAT-BA-10"));
      expect(failing(planCheck(catalog, one, [keySkills], "standard"))).toEqual(["imports"]);
    }
  });

  it("passes the Nebenfach with 60 CP, and fails with the Hauptfach's module for the other language", () => {
    for (const [catalog, modules] of [
      [nfGri, greekMinor],
      [nfLat, latinMinor],
    ] as const) {
      const check = planCheck(catalog, planned([INTRODUCTION, ...modules]), [], "standard");
      expect(failing(check), catalog.id).toEqual([]);
      expect(total(check)).toBe(60);
      const [, ...rest] = modules;
      expect(failing(planCheck(catalog, planned([INTRODUCTION, ...rest]), [], "standard"))).toEqual(["ownLanguage"]);
    }
  });

  it("counts the Bachelorarbeit 20 % and the graded modules 80 % by CP in the Hauptfach, by CP alone in the Nebenfach (§ 12)", () => {
    const major = passed({ [INTRODUCTION]: null, "LAT-BA-04": 1.3, "LAT-BA-05": 2.0, "LAT-BA-15": 2.0 });
    // 0,2 · 2,0 + 0,8 · (12 · 1,3 + 9 · 2,0) / 21 = 0,4 + 0,8 · 1,6 = 1,68.
    expect(overallGrade(hfLat, major, "standard", [keySkills]).grade).toBe(1.68);
    const minor = passed({ "GRI-BA-07": 1.7, "GRI-BA-11a": 1.0 });
    // (12 · 1,7 + 9 · 1,0) / 21 = 29,4 / 21 = 1,4.
    expect(overallGrade(nfGri, minor, "standard").grade).toBe(1.4);
  });
});

describe("B.A. Latein with Nebenfach Griechisch", () => {
  const degree = catalogOf({ programme: "hf-latein-po2020", parts: ["hf-latein-po2020", "nf-griechisch-po2020"] });
  const modules = planned([...latinMajor, ...greekMinor]);

  it("takes a Wahlmodul of 9 CP in place of the second Einführungsmodul (§ 3 Abs. 3)", () => {
    const courses = [keySkills, own("nf-griechisch-po2020:introduction", 9)];
    const check = planCheck(degree, modules, courses, "standard");
    expect(failing(check)).toEqual([]);
    expect(total(check)).toBe(180);
    expect(failing(planCheck(degree, modules, [keySkills], "standard"))).toEqual(["nf-griechisch-po2020:introduction"]);
  });

  it("weighs the two Fachnoten five to three (AT § 29 Abs. 2)", () => {
    const transcript = passed({
      "LAT-BA-04": 1.3,
      "LAT-BA-05": 2.0,
      "LAT-BA-15": 2.0,
      "GRI-BA-07": 1.7,
      "GRI-BA-11a": 1.0,
    });
    const grade = overallGrade(degree, transcript, "standard", [keySkills]);
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.68, 1.4]);
    // (5 · 1,68 + 3 · 1,4) / 8 = 12,6 / 8 = 1,575, cut to 1,57.
    expect(grade.grade).toBe(1.57);
  });
});

describe("B.Ed. Griechisch, PO 2015", () => {
  const subject = ["LAT-GRI-BE-1", "GRI-BE-FD-1", ...[2, 3, 4, 5, 6, 7, 8].map((n) => `GRI-BE-${n}`)];

  it("passes with 81 CP, or 87 with the Bachelorarbeit", () => {
    expect(total(planCheck(bedGri, planned(subject), [], "withoutThesis"))).toBe(81);
    const check = planCheck(bedGri, planned([...subject, "GRI-BE-9"]), [], "withThesis");
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(87);
  });

  it("averages GRI-BE-4, -6 and -7 by CP to one decimal, the Bachelorarbeit outside (BT § 8)", () => {
    const transcript = passed({
      "GRI-BE-2": null,
      "GRI-BE-4": 2.0,
      "GRI-BE-6": 1.3,
      "GRI-BE-7": 2.7,
      "GRI-BE-9": 1.0,
    });
    // (9 · 2,0 + 12 · 1,3 + 9 · 2,7) / 30 = 57,9 / 30 = 1,93, cut to 1,9.
    expect(overallGrade(bedGri, transcript, "withThesis").grade).toBe(1.9);
  });

  it("keeps the Latinum and Graecum semesters apart from the Regelstudienzeit's limit", () => {
    expect(studyRulesOf("bed-griechisch-po2015")?.allExamsBy?.wording).toContain("Latinum oder Graecum");
  });
});
