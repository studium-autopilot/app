/**
 * The catalogs of M.Sc. Economics (standard, three Profillinien, double degree), Economics and Finance, European Economics
 * (Variante A and B) and Quantitative Data Science Methods with invented students: a complete plan passes, a typical mistake
 * fails, and a small transcript gives the Gesamtnote worked out by hand.
 */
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

const planned = (code: string, overrides: Partial<ModuleState> = {}): ModuleState => ({ code, status: "planned", ...overrides });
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
const failing = (check: ReturnType<typeof planCheck>) => check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const failingSums = (check: ReturnType<typeof planCheck>) => check.sums.filter((s) => !s.ok).map((s) => s.blocks.join("+"));

describe("M.Sc. Economics", () => {
  const core = ["E424", "E433", "S422", "CM5_02", "MA5_02"];

  it("passes the standard variant with 60 CP of Specialization Studies", () => {
    const states = plan(...core, "E480", "S414", "E464", "E437", "E432", "E434", "E431", "E410", "B404");
    const check = planCheck(eco, states, [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(areaCheck(eco, states, "standard")).toBeNull();
  });

  it("counts the second of S411 and S422 in Specialization Studies once the student puts it there", () => {
    const rest = plan(...core, "E480", "S414", "E464", "E437", "E432", "E431", "E410", "B404");
    const moved = planCheck(eco, [...rest, planned("S411", { countsIn: "specialization" })], [], "standard");
    expect(moved.blocks.find((b) => b.block === "coreEconometrics")).toMatchObject({ ects: 9, state: "ok" });
    expect(moved.ok).toBe(true);
    const left = planCheck(eco, [...rest, planned("S411")], [], "standard");
    expect(left.blocks.find((b) => b.block === "coreEconometrics")).toMatchObject({ ects: 18, count: { planned: 2, required: 1 }, state: "over" });
  });

  it("fails 15 CP of Free Elective Studies", () => {
    const states = plan(...core, "E480", "S414", "E464", "E437", "E432", "E431", "E410", "B420", "B421");
    const check = planCheck(eco, states, [], "standard");
    expect(failing(check)).toEqual(["specialization", "elective"]);
    expect(failingSums(check)).toEqual(["elective+externalElectives"]);
  });

  // Economic History: compulsory track E480 + E580 = 18, elective track E481 = 9, Specialization 24, free elective DS401.
  const history = [...core, "E480", "E580", "E481", "S414", "E422", "E431", "E432", "DS401"];

  it("passes the Profillinie Economic History and Development", () => {
    const check = planCheck(eco, plan(...history), [], "economicHistory");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails the Profillinie with one compulsory track module", () => {
    const states = plan(...history.filter((c) => c !== "E580"), "E483");
    const check = planCheck(eco, states, [], "economicHistory");
    expect(failing(check)).toEqual(["trackCompulsory"]);
    expect(check.ok).toBe(false);
  });

  // Empirical Methods: S422 in Core Studies, track S412, DS401, E471 (27), Specialization S411 put there and 18 more, free
  // elective B421.
  const empirical = [...plan(...core, "S412", "DS401", "E471", "E431", "E440", "E432", "B421"), planned("S411", { countsIn: "specialization" })];

  it("passes the Profillinie Empirical Methods and Data Analysis", () => {
    const check = planCheck(eco, empirical, [], "empiricalMethods");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails the Profillinie with 9 CP of track modules", () => {
    const states = [...empirical.filter((s) => s.code !== "DS401" && s.code !== "E471"), planned("E434")];
    const check = planCheck(eco, states, [], "empiricalMethods");
    expect(failing(check)).toEqual(["trackElective"]);
    expect(failingSums(check)).toContain("trackElective+specialization");
  });

  // International Economics: compulsory track 24, language E465 9, Specialization 27.
  const international = [...core, "E421", "E440", "E471", "E465", "E480", "S414", "E441", "E432"];

  it("passes the Profillinie International Economics", () => {
    const check = planCheck(eco, plan(...international), [], "internationalEconomics");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails more than 12 CP of elective-only track modules", () => {
    const states = plan(...international.filter((c) => c !== "E440"), "E466");
    expect(failing(planCheck(eco, states, [], "internationalEconomics"))).toEqual(["trackElective"]);
  });

  it("fills the Elective Track minimum with a third compulsory-list module put there", () => {
    const track = plan(...core, "E421", "E471", "E480", "S414", "E441", "E432", "E437");
    const none = planCheck(eco, [...track, planned("E440")], [], "internationalEconomics");
    expect(none.blocks.find((b) => b.block === "trackElective")).toMatchObject({ ects: 0, state: "under" });
    const moved = planCheck(eco, [...track, planned("E440", { countsIn: "trackElective" })], [], "internationalEconomics");
    expect(failing(moved)).toEqual([]);
    expect(moved.ok).toBe(true);
  });

  it("passes the double degree with 60 CP abroad and 27 CP of any modules, and fails 21", () => {
    const abroad = [course("n1", "abroad", 30), course("n2", "abroad", 30)];
    const states = plan("CM5_02", "MA5_02", "E410", "E431", "B404", "E422");
    expect(planCheck(eco, states, abroad, "doubleDegree").ok).toBe(true);
    const short = planCheck(eco, states.filter((s) => s.code !== "B404"), abroad, "doubleDegree");
    expect(failing(short)).toEqual([]);
    expect(failingSums(short)).toEqual(["electives+externalElectives"]);
  });

  it("averages by CP and cuts after two decimals", () => {
    // (9 · 1,3 + 9 · 2,0 + 6 · 1,7) / 24 = 39,9 / 24 = 1,6625 → 1,66.
    const states = [passed("E424", 1.3), passed("E433", 2.0), passed("B404", 1.7)];
    expect(overallGrade(eco, states, "standard").grade).toBe(1.66);
  });
});

describe("M.Sc. Economics and Finance", () => {
  const core = ["E433", "B401", "S411", "CM5_03", "MA5_03"];
  const free = ["B420", "B421", "DS401", "E483"];

  it("passes 9 CP in each specialization and 27 CP of free electives", () => {
    const states = plan(...core, "E441", "E475", "E463", ...free);
    const check = planCheck(ef, states, [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(check.blocks.find((b) => b.block === "elective")).toMatchObject({ ects: 27, state: "ok" });
    const areas = areaCheck(ef, states, "standard");
    expect(areas?.used.map((t) => [t.area.id, t.ects])).toEqual([
      ["economics", 9],
      ["finance", 9],
      ["econometrics", 9],
    ]);
    expect(areas?.ok).toBe(true);
  });

  it("fails a specialization over 9 CP until the student puts the extra module into Free Elective Studies", () => {
    const over = plan(...core, "E441", "E475", "E463", "E431", "B420", "DS401", "E483");
    expect(areaCheck(ef, over, "standard")?.checks.range).toBe(false);
    const moved = [...plan(...core, "E441", "E475", "E463", "B420", "DS401", "E483"), planned("E431", { countsIn: "elective" })];
    expect(areaCheck(ef, moved, "standard")?.ok).toBe(true);
    expect(planCheck(ef, moved, [], "standard").blocks.find((b) => b.block === "elective")).toMatchObject({ ects: 27, state: "ok" });
  });

  it("counts a second core module in the specialization the student picks", () => {
    const states = [...plan(...core, "E441", "E475", ...free), planned("S422", { countsIn: "econometrics" })];
    expect(planCheck(ef, states, [], "standard").ok).toBe(true);
    expect(areaCheck(ef, states, "standard")?.ok).toBe(true);
  });

  it("fails without a finance specialization", () => {
    const states = plan(...core, "E441", "E463", ...free, "B425", "E484");
    const areas = areaCheck(ef, states, "standard");
    expect(areas?.checks.requiredAreas).toBe(false);
    expect(areas?.ok).toBe(false);
  });

  it("averages modules and a graded course from another institution", () => {
    // (9 · 1,0 + 9 · 2,3 + 9 · 1,7 + 6 · 3,0) / 33 = 63 / 33 = 1,909… → 1,90.
    const states = [passed("E433", 1.0), passed("B401", 2.3), passed("E441", 1.7)];
    expect(overallGrade(ef, states, "standard", [course("x1", "externalElectives", 6, 3.0)]).grade).toBe(1.9);
  });
});

describe("M.Sc. European Economics", () => {
  const abroad = [course("p1", "abroad", 30), course("p2", "abroad", 30)];

  it("passes Variante A with two focuses and the year abroad", () => {
    const states = plan("E433", "B401", "E421", "E422", "E475", "B466", "B421");
    const check = planCheck(ee, states, abroad, "variantA");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(check.blocks.find((b) => b.block === "elective")?.ects).toBe(6);
    const areas = areaCheck(ee, states, "variantA");
    expect(areas?.used.map((t) => [t.area.id, t.ects])).toEqual([
      ["internationalEconomics", 18],
      ["finance", 18],
    ]);
    expect(areas?.ok).toBe(true);
  });

  it("fails Variante A with a single focus", () => {
    const states = plan("E433", "B401", "E421", "E422", "E471", "E480", "B421");
    expect(planCheck(ee, states, abroad, "variantA").ok).toBe(true);
    const areas = areaCheck(ee, states, "variantA");
    expect(areas?.checks.areaCount).toBe(false);
    expect(areas?.ok).toBe(false);
  });

  it("fails Free Elective Studies beyond 9 CP", () => {
    const states = plan("E433", "B401", "E421", "E422", "E475", "B466", "B421", "B420");
    const check = planCheck(ee, states, abroad, "variantA");
    expect(check.blocks.find((b) => b.block === "elective")).toMatchObject({ ects: 15, max: 9, state: "over" });
  });

  it("passes Variante B with the thesis in Tübingen, and fails it without a core module", () => {
    const states = plan("E433", "E431", "E410", "B421", "CM5_04", "MA5_04");
    const check = planCheck(ee, states, abroad, "variantB");
    expect(check.ok).toBe(true);
    expect(areaCheck(ee, states, "variantB")?.ok).toBe(true);
    expect(failing(planCheck(ee, states.filter((s) => s.code !== "E433"), abroad, "variantB"))).toEqual(["core"]);
  });

  it("averages modules and graded courses abroad", () => {
    // (9 · 2,0 + 9 · 1,3 + 30 · 1,7) / 48 = 80,7 / 48 = 1,68125 → 1,68.
    const states = [passed("E433", 2.0), passed("B401", 1.3)];
    expect(overallGrade(ee, states, "variantA", [course("p1", "abroad", 30, 1.7)]).grade).toBe(1.68);
  });
});

describe("M.Sc. Quantitative Data Science Methods", () => {
  const standard = ["QDS-FO1", "QDS-FO2", "QDS-FO8", "QDS-FO10", "QDS-PS2", "QDS-PS7", "QDS-PS3", "QDS-PS5"];
  const rest = ["QDS-EC6", "QDS-EC2", "QDS-EC3", "QDS-ML2", "QDS-ML5", "QDS-ML4", "QDS-MT"];

  it("passes the plan without a Studienschwerpunkt", () => {
    const check = planCheck(qds, plan(...standard, ...rest), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("passes every Schwerpunkt's example plan", () => {
    for (const track of ["psychometrics", "econometrics", "machineLearning"]) {
      const codes = qds.rules[track]?.modelPlan.flatMap((e) => (e.kind === "module" ? [e.code] : [])) ?? [];
      expect(planCheck(qds, plan(...codes), [], track).ok, track).toBe(true);
    }
  });

  it("fails the Schwerpunkt Psychometrics with 24 CP in that Wahlbereich", () => {
    const check = planCheck(qds, plan(...standard, ...rest), [], "psychometrics");
    expect(failing(check)).toEqual(["psychometrics"]);
  });

  it("averages by CP, the thesis included", () => {
    // (3 · 1,0 + 6 · 2,0 + 9 · 1,3 + 30 · 1,7) / 48 = 77,7 / 48 = 1,61875 → 1,61.
    const states = [passed("QDS-FO1", 1.0), passed("QDS-PS2", 2.0), passed("QDS-EC6", 1.3), passed("QDS-MT", 1.7)];
    expect(overallGrade(qds, states, "standard").grade).toBe(1.61);
  });
});
