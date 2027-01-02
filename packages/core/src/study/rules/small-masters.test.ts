/**
 * CMEPS, Infection Biology and Control, Medizinische Strahlenwissenschaften and Population-Based Medicine with invented students: a
 * complete plan passes on each profile, a typical mistake fails, a transcript gives the grade worked out by hand, and the degree has
 * its last semester.
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "./check";
import { completePlan, outOfTerm, transcript, unmet, withAdditional } from "./completePlans";
import { overallGrade } from "./grade";

const CMEPS = "ma-cmeps-po2024";
const IBC = "msc-infection-biology-and-control-po2023";
const MRS = "msc-medizinische-strahlenwissenschaften-po2022";
const PBM = "msc-population-based-medicine-po2023";

const grade = (id: ProgrammeId, states: ReturnType<typeof transcript>, track = "standard") =>
  overallGrade(bundledCatalog(id), states, track).grade;
const open = (id: ProgrammeId, track: string, ...chosen: string[]) =>
  unmet(bundledCatalog(id), completePlan(bundledCatalog(id), track, ...chosen), track);

it("are consistent catalogs, whose plans begin no module in a term it isn't offered in", () => {
  for (const id of [CMEPS, IBC, MRS, PBM] as const) {
    expect(catalogIssues(bundledCatalog(id)), id).toEqual([]);
    expect(outOfTerm(bundledCatalog(id)), id).toEqual([]);
  }
});

describe("M.A. CMEPS", () => {
  it("takes 5a with 6b or 5b with 6a in the political science profile, no other pair", () => {
    expect(open(CMEPS, "arabic")).toEqual([]);
    expect(open(CMEPS, "politics", "CMEPS-5a", "CMEPS-6b")).toEqual([]);
    expect(open(CMEPS, "politics", "CMEPS-5b", "CMEPS-6a")).toEqual([]);
    expect(open(CMEPS, "politics", "CMEPS-5a", "CMEPS-6a")).toEqual([["profile", "under"]]);
    expect(open(CMEPS, "politics", "CMEPS-5b", "CMEPS-6b")).toEqual([["profile", "over"]]);
  });

  it("weighs every graded module by its CP, the Cairo semester too", () => {
    const shared = [
      ["CMEPS-1", 1.7],
      ["CMEPS-2", 2.0],
      ["CMEPS-3", 1.3],
      ["CMEPS-4", 1.7],
      ["CMEPS-9", 2.0],
      ["CMEPS-10"],
      ["CMEPS-11"],
      ["CMEPS-12", 1.3],
      ["CMEPS-13", 1.3],
    ] as const;
    // (6 · 1,7 + 12 · 3,3 + 9 · 5,0 + 27 · 1,3 + 12 · 1,0 + 12 · 2,3) / 108 = 169,5 / 108 = 1,5694….
    expect(grade(CMEPS, transcript(...shared, ["CMEPS-7", 1.0], ["CMEPS-8", 2.3]), "arabic")).toBe(1.56);
    // (129,9 + 18 · 1,7 + 6 · 2,0) / 108 = 172,5 / 108 = 1,5972….
    expect(grade(CMEPS, transcript(...shared, ["CMEPS-5b", 1.7], ["CMEPS-6a", 2.0]), "politics")).toBe(1.59);
  });
});

describe("M.Sc. Infection Biology and Control", () => {
  it("is complete with every module only, and weighs the graded ones by their CP", () => {
    const plan = completePlan(bundledCatalog(IBC), "standard");
    expect(unmet(bundledCatalog(IBC), plan)).toEqual([]);
    expect(unmet(bundledCatalog(IBC), withAdditional(plan, "IBC305"))).toEqual([["compulsory", "under"]]);
    // (6 · 1,7 + 3 · 1,0 + 30 · 1,3) / 39 = 52,2 / 39 = 1,3384…; the writing course has no grade.
    expect(grade(IBC, transcript(["IBC101", 1.7], ["IBC105", 1.0], ["IBC106", 4.0], ["IBC401", 1.3]))).toBe(1.33);
  });
});

describe("M.Sc. Medizinische Strahlenwissenschaften", () => {
  const electives = ["MRS-BM1", "MRS-BM2", "MRS-BM14", "MRS-BM17", "MRS-BM24"];

  it("takes two background modules in the MPE profile", () => {
    expect(open(MRS, "mpe", "MRS-BM13", "MRS-BM26")).toEqual([]);
    expect(open(MRS, "mpe", "MRS-BM13")).toEqual([["background", "under"]]);
  });

  it("takes 27 CP of electives and 15 CP of specialisation in the AI profile, and no module in both", () => {
    expect(open(MRS, "ki", ...electives, "MRS-PM1")).toEqual([]);
    expect(open(MRS, "ki", ...electives, "MRS-PM1", "MRS-BM7")).toEqual([["electives", "over"]]);
    const specialised = transcript(["MRS-BM16"], ["MRS-BM23"], ["MRS-BM25"]);
    const plan = completePlan(bundledCatalog(MRS), "ki", ...electives);
    // BM16, BM23 and BM25 stand in both areas: 15 CP once the student puts them into the specialisation.
    const moved = specialised.map((state) => ({ ...state, countsIn: "specialisation" }));
    expect(unmet(bundledCatalog(MRS), [...plan, ...moved], "ki")).toEqual([]);
    expect(unmet(bundledCatalog(MRS), [...plan, ...specialised], "ki")).toEqual([
      ["electives", "over"],
      ["specialisation", "under"],
    ]);
  });

  it("weighs every graded module by its CP", () => {
    // (6 · 2,0 + 9 · 1,7 + 30 · 1,3) / 45 = 66,3 / 45 = 1,4733….
    const states = transcript(["MRS-BM1", 2.0], ["MRS-BM3", 1.7], ["MRS-BMT13", 1.3]);
    expect(grade(MRS, states, "mpe")).toBe(1.47);
  });
});

it("counts the Practicum of Population-Based Medicine with all its CP, as the ordinance says", () => {
  expect(open(PBM, "standard")).toEqual([]);
  // (12 · 1,7 + 6 · 2,3 + 30 · 1,3 + 30 · 1,0) / 78 = 103,2 / 78 = 1,3230…; with a third of its CP it would be 1,33.
  expect(grade(PBM, transcript(["PBM-1", 1.7], ["PBM-2", 2.3], ["PBM-9", 1.3], ["PBM-10", 1.0]))).toBe(1.32);
});

it("weighs the thesis module of Population-Based Medicine as the handbook of everyone before WS 2027/28 does, 80 to 20", () => {
  const thesis = bundledCatalog(PBM).modules.find((m) => m.code === "PBM-10");
  expect(thesis?.assessment).toBe("Masterarbeit (4 Monate, 80 %) und mündliche Prüfung (30 Min., 20 %)");
});

it.each<[ProgrammeId, number]>([
  [CMEPS, 7],
  [IBC, 8],
  [MRS, 8],
  [PBM, 8],
])("%s: all exams by the end of semester %i", (id, semester) => {
  expect(studyRulesOf(id)?.allExamsBy?.studySemester).toBe(semester);
  for (const rules of Object.values(bundledCatalog(id).rules)) expect(rules?.maxStudySemesters).toBe(semester);
});
