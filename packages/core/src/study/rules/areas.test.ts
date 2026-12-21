/** The Schwerpunkte of EcoBA through the generic areas check, with invented modules of chosen sizes. */
import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { catalog, catalogWith, focusModule, state, studyData } from "../testFixtures";
import { areaCheck, areasRelevant, type AreaCheck } from "./areas";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { mayBeAdditional } from "./track";
import type { TrackChoice } from "./types";

const PLANNED = { status: "planned" } as const;
const sized = catalogWith(
  focusModule("X311", ["economicPolicy"], 24),
  focusModule("X312", ["internationalEconomics"], 24),
  focusModule("X313", ["marketing"], 27),
  focusModule("X314", ["bankingAndFinance"], 9),
  focusModule("X315", ["internationalBusiness"], 18),
  focusModule("X316", ["marketing"], 15),
  focusModule("X317", ["managerialAccounting"], 33),
  focusModule("X318", ["dataScience"], 15),
  focusModule("X319", ["electiveStudies"], 24),
);
const checked = (result: AreaCheck | null): AreaCheck => {
  if (!result) throw new Error("no areas block");
  return result;
};
const check = (track: TrackChoice, codes: string[], extra: ModuleState[] = []) =>
  checked(areaCheck(sized, [...codes.map((code) => state(code, PLANNED)), ...extra], track));
const ectsByArea = (result: AreaCheck) => Object.fromEntries(result.used.map((t) => [t.area.id, t.ects]));
const area = (track: TrackChoice, states: ModuleState[]) => ectsByArea(checked(areaCheck(catalog, states, track)));

describe("Schwerpunkte", () => {
  it("Economics: three areas of 15–30 ECTS, 75 in total, two of them economics", () => {
    const result = check("economics", ["X311", "X312", "X313"]);
    expect(ectsByArea(result)).toEqual({ economicPolicy: 24, internationalEconomics: 24, marketing: 27 });
    expect(result).toMatchObject({ totalEcts: 75, required: { min: 75, max: 75 }, ok: true });
    expect(result.byTag).toEqual({ economics: { used: 2, min: 2 }, business: { used: 1, min: 0 } });
    expect(result.checks).toEqual({ areaCount: true, range: true, total: true, tags: true, requiredAreas: true });
  });

  it("reports each broken rule: too small, too large, four areas, wrong total", () => {
    const result = check("ba", ["X314", "X315", "X316", "X317"]);
    expect(result.used.map((t) => t.state)).toEqual(["outOfRange", "ok", "outOfRange", "ok"]);
    expect(result.checks).toEqual({ areaCount: false, range: false, total: false, tags: true, requiredAreas: true });
    expect(result.required.min).toBe(63);
    expect(check("economics", ["X313", "X315", "X311"]).checks.tags).toBe(false);
  });

  it("counts Data Science for both disciplines; ohne Spezialisierung and an open track need one of each", () => {
    for (const track of ["none", "open"] as const) {
      const result = check(track, ["X318", "X311", "X319"]);
      expect(result.byTag).toEqual({ economics: { used: 2, min: 1 }, business: { used: 1, min: 1 } });
      expect(result).toMatchObject({ totalEcts: 63, required: { min: 63 }, ok: true });
    }
  });

  it("takes advanced modules as Elective Studies where the track has no list for them or the student puts them there", () => {
    expect(area("economics", [state("B220", PLANNED)])).toEqual({ electiveStudies: 6 });
    expect(area("economics", [state("E210", { ...PLANNED, countsIn: "electiveStudies" })])).toEqual({});
    expect(area("ba", [state("E210", { ...PLANNED, countsIn: "electiveStudies" })])).toEqual({ electiveStudies: 6 });
    expect(area("none", [state("B220", PLANNED)])).toEqual({});
    expect(area("none", [state("B220", { ...PLANNED, countsIn: "electiveStudies" })])).toEqual({ electiveStudies: 6 });
    expect(area("economics", [state("B220")])).toEqual({});
  });

  it("counts only planned modules; a module put in an area it can't count in is listed as unassigned", () => {
    const result = check(
      "economics",
      ["X311"],
      [state("E313", { status: "planned", countsIn: "marketing" }), state("X312")],
    );
    expect(ectsByArea(result)).toEqual({ economicPolicy: 24 });
    expect(result.unassigned).toEqual(["E313"]);
    expect(result.areas).toHaveLength(11);
  });

  it("uses the module's first area by default and accepts Elective Studies for any focus module", () => {
    const states = [state("DS320", PLANNED), state("E313", { ...PLANNED, countsIn: "electiveStudies" })];
    expect(area("economics", states)).toEqual({ dataScience: 6, electiveStudies: 6 });
  });

  it("counts a module imported as passed, never planned, like ECTS and grade do (bug #5)", () => {
    const states = [state("E311", { status: "passed", grade: 1.7 })];
    expect(area("economics", states)).toEqual({ economicPolicy: 6 });
    expect(ectsSummary(studyData({ modules: states }), "2027-03-01").earned).toBe(6);
    expect(overallGrade(catalog, states, "economics").grade).toBe(1.7);
  });

  it("counts recognised, planned and running modules alike", () => {
    const states = (["recognised", "running", "planned", "registered"] as const).map((status, i) =>
      state(["E311", "E313", "E314", "E315"][i] as string, { status }),
    );
    expect(area("economics", states)).toEqual({ economicPolicy: 24 });
  });
});

describe("when the Schwerpunkte section matters", () => {
  it("from the 2nd study semester, or once a module the track doesn't require is planned", () => {
    expect(areasRelevant(catalog, [], "economics", 1, false)).toBe(false);
    expect(areasRelevant(catalog, [], "economics", 2, false)).toBe(true);
    expect(areasRelevant(catalog, [], "economics", 3, true)).toBe(false);
    expect(areasRelevant(catalog, [state("E313", PLANNED)], "economics", 1, false)).toBe(true);
    expect(areasRelevant(catalog, [state("B220", PLANNED)], "economics", 1, false)).toBe(true);
    expect(areasRelevant(catalog, [state("E230", PLANNED)], "economics", 1, false)).toBe(false);
  });

  it("stays true in semester 1 when an elective module is planned even if additionalMaxEcts is 0", () => {
    const ekwMa = bundledCatalog("ma-empirische-kulturwissenschaft-po2024");
    const musa = ekwMa.modules.find((m) => m.code === "EKW-MA-MuSa-01");
    expect(musa).toBeDefined();
    expect(musa && mayBeAdditional(ekwMa, musa, "standard")).toBe(false);
    expect(areasRelevant(ekwMa, [], "standard", 1, false)).toBe(false);
    expect(areasRelevant(ekwMa, [state("EKW-MA-MuSa-01", PLANNED)], "standard", 1, false)).toBe(true);
  });
});
