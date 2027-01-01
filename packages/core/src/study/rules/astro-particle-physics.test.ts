/**
 * M.Sc. Astro and Particle Physics, PO 2025 and PO 2017, with invented students: only 12 of the 24 CP Specialisation count
 * towards the grade, and the student says which (BT § 13, PO 2017 § 10). Every module starts in the graded half until it is moved.
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { catalogModuleInText } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { countsInChoice } from "./track";

const planned = (codes: readonly string[], countsIn?: string): ModuleState[] =>
  codes.map((code) => ({ code, status: "planned", ...(countsIn ? { countsIn } : {}) }));
const passed = (code: string, grade: number, countsIn?: string): ModuleState => ({
  code,
  status: "passed",
  grade,
  ...(countsIn ? { countsIn } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

const po2025 = bundledCatalog("msc-astro-and-particle-physics-po2025");
const po2017 = bundledCatalog("msc-astro-and-particle-physics-po2017");
const shared = ["APP101", "APP102", "APP103", "APP104", "APP201", "APP202", "APP301", "APP403"];

describe.each([
  ["PO 2025", po2025, [...shared, "APP105", "APP401", "APP402"]],
  ["PO 2017", po2017, [...shared, "APP17-APP401", "APP17-APP402"]],
])("M.Sc. Astro and Particle Physics, %s", (_po, catalog, codes) => {
  it("passes a complete plan with 120 CP once two Specialisation modules are moved out of the grade", () => {
    const check = planCheck(
      catalog,
      [...planned(codes), ...planned(["APP211", "APP212"], "electivesOther")],
      [],
      "standard",
    );
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(check.blocks.reduce((sum, b) => sum + b.ects, 0)).toBe(120);
  });

  it("says that 24 CP stand in the graded half while none is moved, and offers the other half", () => {
    const states = planned([...codes, "APP211", "APP212"]);
    expect(failing(planCheck(catalog, states, [], "standard"))).toEqual([
      ["electivesGraded", "over"],
      ["electivesOther", "under"],
    ]);
    const module = catalog.modules.find((m) => m.code === "APP211")!;
    expect(countsInChoice(catalog, module, "standard")?.options.map((option) => option.id)).toEqual([
      "electivesGraded",
      "electivesOther",
    ]);
  });

  it("weighs the thesis 67 % and APP101, APP102 and the 12 CP chosen 33 %", () => {
    // (9 · 2,3 + 9 · 1,7 + 6 · 1,0 + 6 · 1,3) / 30 = 49,8 / 30 = 1,66; 0,67 · 1,0 + 0,33 · 1,66 = 1,2178 → 1,21
    const transcript = [
      passed("APP101", 2.3),
      passed("APP102", 1.7),
      passed("APP201", 1.0),
      passed("APP202", 1.3),
      passed("APP211", 4.0, "electivesOther"),
      passed("APP403", 1.0),
    ];
    expect(overallGrade(catalog, transcript, "standard").grade).toBe(1.21);
  });
});

it("says that APP222 runs only every second year (handbook p. 31), and names no term for it", () => {
  const module = po2025.modules.find((m) => m.code === "APP222");
  expect(module?.assessment).toContain("nur jedes zweite Jahr");
  expect(module?.offered).toEqual([]);
});

describe("APP401 and APP402", () => {
  it("name each PO's own module: 12 CP under PO 2025, 15 under PO 2017", () => {
    const title = "APP401 Scientific Specialisation in Thesis Topic";
    expect(catalogModuleInText(po2025, title)).toMatchObject({ code: "APP401", ects: 12 });
    expect(catalogModuleInText(po2017, title)).toMatchObject({ code: "APP17-APP401", ects: 15 });
  });
});
