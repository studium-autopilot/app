/**
 * B.Sc. Medizintechnik (PO 2020, 2024, 2025; with Stuttgart) and B.Sc. Pflege (PO 2020, 2025; with the Hochschule Esslingen) with
 * invented students: complete plans, the grades worked out by hand from the Besondere Teile, the first deadlines, and what only the
 * partner university knows.
 */
import { describe, expect, it } from "vitest";
import { profileInCatalog } from "../catalog/lookup";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { examForm, withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { studyData } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const TODAY = "2027-01-02";
const planCodes = (catalog: ProgrammeCatalog) => [
  ...new Set(catalog.rules.standard!.modelPlan.flatMap((entry) => (entry.kind === "module" ? [entry.code] : []))),
];
const passed = (codes: readonly string[], grade?: (code: string) => number): ModuleState[] =>
  codes.map((code) => ({ code, status: "passed", ...(grade ? { grade: grade(code) } : {}) }));
const summary = (catalog: ProgrammeCatalog, modules: readonly ModuleState[], studyStart = "WS 2026/27") => {
  const fields = { programme: catalog.id, studyStart, track: "open", leaveSemesters: [] };
  return ectsSummary(studyData({ catalog, profile: profileInCatalog(catalog, fields), modules }), TODAY);
};

/** The plan's CP per semester, which the first start and the path show. */
const load = (catalog: ProgrammeCatalog) => {
  const sums: number[] = [];
  for (const { studySemester, ects } of catalog.rules.standard!.modelPlan)
    sums[studySemester - 1] = (sums[studySemester - 1] ?? 0) + ects;
  return sums;
};

describe("B.Sc. Medizintechnik", () => {
  const free = (ects: number) => [{ id: "sq", title: "Technikethik", ects, passed: true }];
  const po = (year: number) => bundledCatalog(`bsc-medizintechnik-po${year}`);

  it.each([
    [2025, ["MT24_K1", "MT24_K2", "MT24_E2", "MT24_E3"], 6],
    [2024, ["MT24_K1", "MT24_K2", "MT24_E2", "MT24_E3"], 6],
    [2020, ["MT20-K1", "MT20-K2", "MT20-E1", "MT20-E2"], 9],
  ] as const)(
    "PO %i: the plan with two whole Kompetenzfelder makes 180 CP, with one and a half it doesn't",
    (year, electives, sq) => {
      const catalog = po(year);
      expect(catalogIssues(catalog)).toEqual([]);
      const modules = passed([...planCodes(catalog), ...electives]);
      expect(planCheck(catalog, modules, free(sq), "open").ok).toBe(true);
      const half = modules.filter((state) => state.code !== electives[1]);
      expect(planCheck(catalog, half, free(sq), "open").ok).toBe(false);
    },
  );

  it("spreads the CP over the semesters without an overfull one", () => {
    for (const year of [2025, 2024]) expect(load(po(year)), String(year)).toEqual([33, 30, 30, 27, 30, 30]);
    expect(load(po(2020))).toEqual([33, 33, 30, 30, 30, 24]);
  });

  it("weighs the Abschlussmodul twice, with two decimals", () => {
    const grade = (year: number, electives: readonly string[], thesis: number) => {
      const catalog = po(year);
      const own = catalog.rules.standard!.thesis;
      const graded = passed([...planCodes(catalog), ...electives], (code) => (code === own ? thesis : 2));
      return overallGrade(catalog, graded, "open").grade;
    };
    // 162 CP at 2,0 and 2 · 12 CP at 1,0: 348 / 186 = 1,8709…
    for (const year of [2025, 2024]) expect(grade(year, ["MT24_K1", "MT24_K2", "MT24_E2", "MT24_E3"], 1)).toBe(1.87);
    // 159 CP at 2,0 and 2 · 12 CP at 4,0: 414 / 183 = 2,2622…
    expect(grade(2020, ["MT20-K1", "MT20-K2", "MT20-E1", "MT20-E2"], 4)).toBe(2.26);
  });

  it("marks what Stuttgart teaches, never the thesis or the free courses, which are at either university", () => {
    for (const year of [2025, 2024, 2020]) {
      const catalog = po(year);
      const partner = catalog.modules.filter((module) => module.taughtAt === "partner").map((module) => module.code);
      expect(partner.length, String(year)).toBeGreaterThan(40);
      expect(partner).not.toContain(catalog.rules.standard!.thesis);
      expect(
        partner.some((code) => /SQ[23]$/.test(code)),
        String(year),
      ).toBe(false);
    }
  });

  it("starts and ends each PO on its day, and admits to the thesis by the CP of the first four semesters", () => {
    const rules = [2020, 2024, 2025].map((year) => studyRulesOf(`bsc-medizintechnik-po${year}`));
    expect(rules.map((rule) => rule?.po.from)).toEqual(["WS 2020/21", "WS 2024/25", "WS 2025/26"]);
    expect(rules.map((rule) => rule?.po.until)).toEqual(["2029-09-30", "2030-09-30", null]);
    expect(rules.map((rule) => rule?.thesis?.admission?.ects)).toEqual([126, 120, 120]);
    expect(rules.map((rule) => rule?.additional?.sources[0]?.ref)).toEqual([
      "§ 2 Abs. 2 S. 4",
      "§ 2 Abs. 3",
      "§ 2 Abs. 3",
    ]);
  });

  it("wants the certificate within a week, and dates the first retake only", () => {
    for (const year of [2020, 2024, 2025]) {
      const procedure = examProcedureOf(`bsc-medizintechnik-po${year}`)!;
      expect(procedure.illness.certificate, String(year)).toMatchObject({ calendarDays: 7 });
      expect(procedure.retake, String(year)).toMatchObject({ withinSemesters: [2], maxAttempts: 3 });
    }
  });
});

describe("B.Sc. Pflege", () => {
  const po2025 = bundledCatalog("bsc-pflege-po2025");
  const po2020 = bundledCatalog("bsc-pflege-po2020");
  const WAHL = ["PFL20-2.1.1", "PFL20-2.2.2", "PFL20-2.3.3"];

  it("makes 210 CP with every module, in PO 2020 with one elective of each stage", () => {
    for (const [catalog, codes] of [
      [po2025, planCodes(po2025)],
      [po2020, [...planCodes(po2020), ...WAHL]],
    ] as const) {
      expect(catalogIssues(catalog)).toEqual([]);
      expect(summary(catalog, passed(codes)), catalog.id).toMatchObject({ earned: 210, total: 210, complete: true });
      expect(summary(catalog, passed(codes.slice(1))).complete, catalog.id).toBe(false);
      expect(load(catalog), catalog.id).toEqual(Array(7).fill(30));
    }
  });

  it("weighs the Bachelorarbeit twice and cuts after one decimal", () => {
    // 175 graded CP at 2,0 and 2 · 10 CP at 1,0: 370 / 195 = 1,897…, cut.
    const graded = passed(planCodes(po2025), (code) => (code === "PFL-4.1" ? 1 : 2));
    expect(overallGrade(po2025, graded, "open").grade).toBe(1.8);
    // 172 graded CP at 2,0 and 2 · 9 CP at 4,0: 416 / 190 = 2,189…, cut; the thesis once would be 2,09….
    const older = passed([...planCodes(po2020), ...WAHL], (code) => (code === "PFL20-5.1" ? 4 : 2));
    expect(overallGrade(po2020, older, "open").grade).toBe(2.1);
  });

  it("dates the three modules the ordinance wants by the end of semester 3", () => {
    expect(summary(po2025, [], "WS 2026/27").orientation).toMatchObject({
      kind: "moduleDeadline",
      deadline: "2028-03-31",
      met: false,
    });
    expect(summary(po2025, passed(["PFL-1.02", "PFL-1.03", "PFL-3.2"])).orientation?.met).toBe(true);
    expect(summary(po2020, passed(["PFL20-1.02", "PFL20-1.05"])).orientation).toMatchObject({
      deadline: "2028-03-31",
      met: false,
    });
  });

  it("gives the parts of the state exam no day to withdraw, and every other Klausur the working day before", () => {
    for (const catalog of [po2025, po2020]) {
      const procedure = examProcedureOf(catalog.id)!;
      const state = catalog.rules.standard!.blocks.find((block) => block.id === "staatspruefung")!.pool;
      const codes = "codes" in state ? state.codes : [];
      expect(codes.length).toBeGreaterThan(4);
      for (const module of catalog.modules.filter(({ code }) => codes.includes(code)))
        expect(withdrawalDeadline(procedure, "2029-07-16", examForm(module.assessment)), module.code).toBeNull();
      expect(withdrawalDeadline(procedure, "2027-02-01", "written")).toBe("2027-01-29");
      // Six working days before a Monday, neither Saturdays nor Sundays counted.
      expect(withdrawalDeadline(procedure, "2027-02-01", "oral")).toBe("2027-01-22");
      expect(procedure.retake).toMatchObject({ withinSemesters: [], maxAttempts: 3 });
      expect(procedure.passing).toMatchObject({ averageDecimals: 2, averageCut: true });
      expect(procedure.inspection.withinWeeks).toBe(4);
    }
    const validity = [po2020, po2025].map((catalog) => studyRulesOf(catalog.id)?.po);
    expect(validity).toMatchObject([
      { from: "WS 2020/21", until: "2031-09-30" },
      { from: "WS 2025/26", until: null },
    ]);
  });
});
