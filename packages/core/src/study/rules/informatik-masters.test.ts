/**
 * The Informatik department's Master catalogs (Informatik, Bioinformatik, Machine Learning) with invented students: a complete
 * plan passes, a typical mistake fails, and a small transcript gives the Gesamtnote worked out by hand (one decimal, cut). A
 * module many areas list counts in the first until the student moves it (`countsIn`).
 */
import { describe, expect, it } from "vitest";
import bioJson from "../../../data/catalogs/msc-bioinformatik-po2021.json";
import infoJson from "../../../data/catalogs/msc-informatik-po2021.json";
import mlJson from "../../../data/catalogs/msc-machine-learning-po2021.json";
import { moduleCodeInText } from "../../moduleCode";
import { catalogModuleInText } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const info = infoJson as unknown as ProgrammeCatalog;
const bio = bioJson as unknown as ProgrammeCatalog;
const ml = mlJson as unknown as ProgrammeCatalog;

const planned = (code: string, countsIn?: string): ModuleState => ({
  code,
  status: "planned",
  ...(countsIn ? { countsIn } : {}),
});
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const course = (id: string, block: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);

describe("M.Sc. Informatik", () => {
  const prak = ["INFO-4194", "INFO-4210", "INFO-4211"];
  const tech = ["INFO-4312", "INFO-4315", "INFO-4316"];
  const theo = ["INFO-4413", "INFO-4431", "INFO-4411"];
  const wahl = ["INFO-4177", "INFO-4998", "INFO-4313"];
  const fokus = ["BIO-4394", "MEDZ-4310", "BIO-4240", "BIO-4322"];
  const areas = [...prak, ...tech, ...theo, ...wahl];

  it("passes 18 CP in each area, 18 in the focus and the thesis", () => {
    const check = planCheck(
      info,
      [...areas, ...fokus, "INFO-4999"].map((code) => planned(code)),
      [],
      "fokus",
    );
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("counts a module many areas list where the student puts it", () => {
    // A fourth Praktische Informatik module overfills that area until it is moved to the focus.
    const states = [...areas, "BIO-4394", "BIO-4240", "BIO-4322", "INFO-4212", "INFO-4999"];
    expect(
      failing(
        planCheck(
          info,
          states.map((code) => planned(code)),
          [],
          "fokus",
        ),
      ),
    ).toEqual(["prak", "fokus"]);
    const moved = states.map((code) => planned(code, code === "INFO-4212" ? "fokus" : undefined));
    expect(planCheck(info, moved, [], "fokus").ok).toBe(true);
  });

  it("takes the Basismodule as entered courses, 18 CP", () => {
    const states = [...areas, "INFO-4999"].map((code) => planned(code));
    expect(planCheck(info, states, [course("b1", "basis", 9), course("b2", "basis", 9)], "basis").ok).toBe(true);
    expect(failing(planCheck(info, states, [course("b1", "basis", 9)], "basis"))).toEqual(["basis"]);
  });

  it("averages the graded modules by CP and cuts after one decimal (BT § 16)", () => {
    // (6 · 1,3 + 6 · 2,3 + 9 · 1,7) / 21 = 36,9 / 21 = 1,757…, cut to 1,7.
    const transcript = [passed("INFO-4194", 1.3), passed("INFO-4413", 2.3), passed("INFO-4998", 1.7)];
    expect(overallGrade(info, transcript, "fokus").grade).toBe(1.7);
  });
});

describe("M.Sc. Bioinformatik", () => {
  const core = [
    "BIO-4110",
    "BIO-4120",
    "BIO-4103",
    "BIO-4394",
    "BIO-4241",
    "BIO-4240",
    "BIO-4220",
    "MEDZ-4522",
    "BIO-4999",
  ];
  const variantA = [...core, "INFO-4194", "INFO-4413", "INFO-4312", "INFO-4315", "INFO-4316"];
  const life = [course("l1", "life", 9), course("l2", "life", 9)];

  it("passes Variante A: Informatik 30 CP, life sciences 18", () => {
    const check = planCheck(
      bio,
      variantA.map((code) => planned(code)),
      life,
      "variantA",
    );
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("counts a 9-CP Informatik module in INFO-INFO, never in the 6-CP Praktische or Theoretische area", () => {
    const states = [...core, "INFO-4194", "INFO-4413", "INFO-4141", "INFO-4417"].map((code) => planned(code));
    const check = planCheck(bio, states, life, "variantA");
    expect(check.blocks.filter((b) => b.block.startsWith("info"))).toMatchObject([
      { block: "infoPrak", ects: 6, state: "ok" },
      { block: "infoTheo", ects: 6, state: "ok" },
      { block: "infoInfo", ects: 18, state: "ok" },
    ]);
  });

  it("fails Variante A's plan under Variante B, which has 9 CP Informatik and 27 Bioinformatik basics", () => {
    expect(
      failing(
        planCheck(
          bio,
          variantA.map((code) => planned(code)),
          life,
          "variantB",
        ),
      ),
    ).toEqual(["bioInfo", "infoInfo", "life"]);
    const variantB = [...core, "INFO-4312", "INFO-4313"].map((code) => planned(code));
    const courses = [
      course("b1", "bioInfo", 9),
      course("b2", "bioInfo", 9),
      course("b3", "bioInfo", 9),
      course("l1", "life", 12),
    ];
    expect(planCheck(bio, variantB, courses, "variantB").ok).toBe(true);
  });

  it("finds a module in a title by its BIO- code past the list's dash-less form, and BIOINF4270 by its own", () => {
    expect(catalogModuleInText(bio, "BIOINF4110 / BIO-4110 Sequence Bioinformatics")?.code).toBe("BIO-4110");
    expect(catalogModuleInText(bio, "BIOINF4270 Computational Workflows for Biomedical Data")?.code).toBe("BIOINF4270");
    expect(catalogModuleInText(ml, "BIOINF4270 Computational Workflows for Biomedical Data")).toBeNull();
  });

  it("reads INFO-4317a as a module of its own, not as INFO-4317 (the catalogs have no INFO-4317a)", () => {
    expect(moduleCodeInText("INFO-4317a Advanced Computer Architecture")).toBe("INFO-4317a");
    for (const catalog of [info, bio, ml]) {
      expect(catalogModuleInText(catalog, "INFO-4317a Advanced Computer Architecture")).toBeNull();
      expect(catalogModuleInText(catalog, "INFO-4317 Parallele Rechnerarchitekturen")?.code).toBe("INFO-4317");
    }
  });

  it("averages by CP and cuts after one decimal (BT § 16)", () => {
    // (9 · 1,0 + 9 · 2,7 + 3 · 1,3) / 21 = 37,2 / 21 = 1,771…, cut to 1,7.
    const transcript = [passed("BIO-4110", 1.0), passed("BIO-4120", 2.7), passed("BIO-4103", 1.3)];
    expect(overallGrade(bio, transcript, "variantA").grade).toBe(1.7);
  });
});

describe("M.Sc. Machine Learning", () => {
  const foundations = ["ML-4201", "ML-4202", "ML-4103"];
  const diverse = ["INFO-4210", "INFO-4177", "MEDZ-4991", "ML-4320", "ML-4302", "ML-4301"];
  const generalCs = ["INFO-4311", "INFO-4312", "INFO-4317"];
  // Expanded Perspectives takes graded modules only (BT § 5 Abs. 5).
  const expanded = [course("e1", "expanded", 6, 4.0), course("e2", "expanded", 6, 3.7)];

  it("passes Foundations 24, Diverse Topics 36, General Computer Science 18, Expanded Perspectives 12 and the thesis", () => {
    const check = planCheck(
      ml,
      [...foundations, ...diverse, ...generalCs, "ML-4999"].map((code) => planned(code)),
      expanded,
      "standard",
    );
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with a foundation module short", () => {
    const states = [...foundations.slice(0, 2), ...diverse, ...generalCs, "ML-4999"].map((code) => planned(code));
    expect(failing(planCheck(ml, states, expanded, "standard"))).toEqual(["foundations"]);
  });

  it("leaves Expanded Perspectives out of the Gesamtnote (BT § 15)", () => {
    // (9 · 1,3 + 6 · 2,0) / 15 = 23,7 / 15 = 1,58, cut to 1,5; the 4,0 and 3,7 in Expanded Perspectives don't count.
    expect(overallGrade(ml, [passed("ML-4201", 1.3), passed("ML-4103", 2.0)], "standard", expanded).grade).toBe(1.5);
  });
});
