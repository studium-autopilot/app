import { describe, expect, it } from "vitest";
import ecoJson from "../../../data/catalogs/msc-economics-po2023.json";
import efJson from "../../../data/catalogs/msc-economics-and-finance-po2023.json";
import eeJson from "../../../data/catalogs/msc-european-economics-po2023.json";
import qdsJson from "../../../data/catalogs/msc-quantitative-data-science-methods-po2023.json";
import type { ModuleState } from "../plan/status";
import { areaCheck } from "./areas";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const eco = ecoJson as unknown as ProgrammeCatalog;
const ef = efJson as unknown as ProgrammeCatalog;
const ee = eeJson as unknown as ProgrammeCatalog;
const qds = qdsJson as unknown as ProgrammeCatalog;

const planned = (code: string, overrides: Partial<ModuleState> = {}): ModuleState => ({
  code,
  status: "planned",
  ...overrides,
});
const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const course = (id: string, block: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const plan = (...codes: string[]) => codes.map((code) => planned(code));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);

describe("M.Sc. Economics programmes", () => {
  it("M.Sc. Economics: standard, Profillinien, double degree, countsIn move, and truncated grade", () => {
    const core = ["E424", "E433", "S422", "CM5_02", "MA5_02"];
    const std = plan(...core, "E480", "S414", "E464", "E437", "E432", "E434", "E431", "E410", "B404");
    expect(planCheck(eco, std, [], "standard").ok).toBe(true);
    const rest = plan(...core, "E480", "S414", "E464", "E437", "E432", "E431", "E410", "B404");
    expect(planCheck(eco, [...rest, planned("S411", { countsIn: "specialization" })], [], "standard").ok).toBe(true);
    expect(failing(planCheck(eco, [...rest, planned("S411")], [], "standard"))).toContain("coreEconometrics");
    expect(
      planCheck(
        eco,
        plan(...core, "E480", "E580", "E481", "S414", "E422", "E431", "E432", "DS401"),
        [],
        "economicHistory",
      ).ok,
    ).toBe(true);
    expect(
      planCheck(
        eco,
        [
          ...plan(...core, "S412", "DS401", "E471", "E431", "E440", "E432", "B421"),
          planned("S411", { countsIn: "specialization" }),
        ],
        [],
        "empiricalMethods",
      ).ok,
    ).toBe(true);
    expect(
      planCheck(
        eco,
        plan(...core, "E421", "E440", "E471", "E465", "E480", "S414", "E441", "E432"),
        [],
        "internationalEconomics",
      ).ok,
    ).toBe(true);
    expect(
      planCheck(
        eco,
        plan("CM5_02", "MA5_02", "E410", "E431", "B404", "E422"),
        [course("n1", "abroad", 30), course("n2", "abroad", 30)],
        "doubleDegree",
      ).ok,
    ).toBe(true);
    expect(overallGrade(eco, [passed("E424", 1.3), passed("E433", 2.0), passed("B404", 1.7)], "standard").grade).toBe(
      1.66,
    );
  });

  it("M.Sc. Economics and Finance: 3 specializations + electives, area range/required failure, external course grade", () => {
    const core = ["E433", "B401", "S411", "CM5_03", "MA5_03"];
    const free = ["B420", "B421", "DS401", "E483"];
    const ok = plan(...core, "E441", "E475", "E463", ...free);
    expect(planCheck(ef, ok, [], "standard").ok).toBe(true);
    expect(areaCheck(ef, ok, "standard")?.ok).toBe(true);
    expect(
      areaCheck(ef, plan(...core, "E441", "E463", ...free, "B425", "E484"), "standard")?.checks.requiredAreas,
    ).toBe(false);
    expect(
      overallGrade(ef, [passed("E433", 1.0), passed("B401", 2.3), passed("E441", 1.7)], "standard", [
        course("x1", "externalElectives", 6, 3.0),
      ]).grade,
    ).toBe(1.9);
  });

  it("M.Sc. European Economics: Variante A/B, focus count failure, abroad grade", () => {
    const abroad = [course("p1", "abroad", 30), course("p2", "abroad", 30)];
    const varA = plan("E433", "B401", "E421", "E422", "E475", "B466", "B421");
    expect(planCheck(ee, varA, abroad, "variantA").ok).toBe(true);
    expect(areaCheck(ee, varA, "variantA")?.ok).toBe(true);
    expect(
      areaCheck(ee, plan("E433", "B401", "E421", "E422", "E471", "E480", "B421"), "variantA")?.checks.areaCount,
    ).toBe(false);
    expect(planCheck(ee, plan("E433", "E431", "E410", "B421", "CM5_04", "MA5_04"), abroad, "variantB").ok).toBe(true);
    expect(
      overallGrade(ee, [passed("E433", 2.0), passed("B401", 1.3)], "variantA", [course("p1", "abroad", 30, 1.7)]).grade,
    ).toBe(1.68);
  });

  it("M.Sc. Quantitative Data Science Methods: standard, tracks, track failure, and grade", () => {
    const std = [
      "QDS-FO1",
      "QDS-FO2",
      "QDS-FO8",
      "QDS-FO10",
      "QDS-PS2",
      "QDS-PS7",
      "QDS-PS3",
      "QDS-PS5",
      "QDS-EC6",
      "QDS-EC2",
      "QDS-EC3",
      "QDS-ML2",
      "QDS-ML5",
      "QDS-ML4",
      "QDS-MT",
    ];
    expect(planCheck(qds, plan(...std), [], "standard").ok).toBe(true);
    expect(failing(planCheck(qds, plan(...std), [], "psychometrics"))).toEqual(["psychometrics"]);
    for (const track of ["psychometrics", "econometrics", "machineLearning"]) {
      const codes = qds.rules[track]?.modelPlan.flatMap((e) => (e.kind === "module" ? [e.code] : [])) ?? [];
      expect(planCheck(qds, plan(...codes), [], track).ok, track).toBe(true);
    }
    expect(
      overallGrade(
        qds,
        [passed("QDS-FO1", 1.0), passed("QDS-PS2", 2.0), passed("QDS-EC6", 1.3), passed("QDS-MT", 1.7)],
        "standard",
      ).grade,
    ).toBe(1.61);
  });
});
