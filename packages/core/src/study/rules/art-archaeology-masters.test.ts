/**
 * The Masters Kunstgeschichte (PO 2020 and 2025), Ethnologie, Ur- und Frühgeschichtliche Archäologie, Archäologie des Mittelalters
 * und der Neuzeit and Archaeology with invented students: a complete plan passes on each Profillinie, a typical mistake fails, and a
 * transcript gives the grade worked out by hand.
 */
import { describe, expect, it } from "vitest";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf } from "../regulations/registry";
import { catalogIssues } from "./check";
import { completePlan, outOfTerm, transcript, unmet, withAdditional } from "./completePlans";
import { overallGrade } from "./grade";

const KUG_2020 = "ma-kunstgeschichte-po2020";
const KUG_2025 = "ma-kunstgeschichte-po2025";
const ETHNO = "ma-ethnologie-po2020";
const UFG = "ma-ufg-po2021";
const MEDIEVAL = "ma-archaeologie-des-mittelalters-und-der-neuzeit-po2021";
const ARCHAEOLOGY = "ma-archaeology-po2022";

const grade = (id: ProgrammeId, states: ReturnType<typeof transcript>, track = "standard") =>
  overallGrade(bundledCatalog(id), states, track).grade;
const plan = (id: ProgrammeId, track = "standard", ...chosen: string[]) =>
  completePlan(bundledCatalog(id), track, ...chosen);
const open = (id: ProgrammeId, states: ReturnType<typeof plan>, track = "standard") =>
  unmet(bundledCatalog(id), states, track);

const MUSEUM = [
  ["MA-MuSa-01", 2.0],
  ["MA-MuSa-02", 1.7],
  ["MA-MuSa-03", 1.0],
] as const;

it("are consistent catalogs, whose plans begin no module in a term it isn't offered in", () => {
  for (const id of [KUG_2020, KUG_2025, ETHNO, UFG, MEDIEVAL, ARCHAEOLOGY] as const) {
    expect(catalogIssues(bundledCatalog(id)), id).toEqual([]);
    expect(outOfTerm(bundledCatalog(id)), id).toEqual([]);
  }
});

describe("M.A. Kunstgeschichte", () => {
  const core = [
    ["KUG-MA-01", 1.7],
    ["KUG-MA-02", 2.0],
    ["KUG-MA-03", 1.3],
    ["KUG-MA-04", 2.3],
    ["KUG-MA-07"],
    ["KUG-MA-08", 1.3],
  ] as const;

  it("replaces modules 05 and 06 by a Profillinie, Digital Humanities only since the PO 2025", () => {
    for (const [id, tracks] of [
      [KUG_2020, ["standard", "museum"]],
      [KUG_2025, ["standard", "museum", "digitalHumanities"]],
    ] as const) {
      expect(Object.keys(bundledCatalog(id).rules), id).toEqual(tracks);
      for (const track of tracks) expect(open(id, plan(id, track), track), `${id} ${track}`).toEqual([]);
      const withoutExhibition = withAdditional(plan(id, "museum"), "MA-MuSa-03");
      expect(open(id, withoutExhibition, "museum"), id).toEqual([["profile", "under"]]);
    }
  });

  it("weighs the Prüfungsmodul 40 % and every other graded module by CP without a Profillinie", () => {
    // (12 · 3,7 + 15 · 3,6 + 15 · 3,7) / 84 = 153,9 / 84 = 1,8321…; 0,6 · 1,8321… + 0,4 · 1,3 = 1,6192….
    const standard = transcript(...core, ["KUG-MA-05", 2.0], ["KUG-MA-06", 1.7]);
    expect(grade(KUG_2020, standard)).toBe(1.61);
    expect(grade(KUG_2025, standard)).toBe(1.61);
  });

  it("weighs a Profillinie 20 % since the PO 2025, and by its CP before", () => {
    const museum = transcript(...core, ["MA-MuSa-01", 3.0], ["MA-MuSa-02", 3.0], ["MA-MuSa-03", 3.0]);
    // (98,4 + 30 · 3,0) / 84 = 2,2428…; 0,6 · 2,2428… + 0,52 = 1,8657….
    expect(grade(KUG_2020, museum, "museum")).toBe(1.86);
    // 0,4 · 98,4 / 54 + 0,2 · 3,0 + 0,52 = 0,7288… + 0,6 + 0,52 = 1,8488….
    expect(grade(KUG_2025, museum, "museum")).toBe(1.84);
    // Digital Humanities inside its 20 %: 3/10, 3/10, 4/10: 0,06 · 1,3 + 0,06 · 3,0 + 0,08 · 1,0 = 0,338; 1,5868….
    const digital = transcript(...core, ["MA-DiHu-01", 1.3], ["MA-DiHu-02", 3.0], ["MA-DiHu-03", 1.0]);
    expect(grade(KUG_2025, digital, "digitalHumanities")).toBe(1.58);
  });

  it("finds the PO 2020 until a start in SS 2025, the PO 2025 after, and for everyone after 31.03.2029", () => {
    const family = familyOf(KUG_2020);
    if (!family) throw new Error("no family");
    expect(defaultPo(family, "SS 2025", "2027-01-02")).toBe(KUG_2020);
    expect(defaultPo(family, "WS 2025/26", "2027-01-02")).toBe(KUG_2025);
    expect(poChoices(family, "SS 2025", "2029-03-31").map((po) => po.id)).toEqual([KUG_2025, KUG_2020]);
    expect(poChoices(family, "SS 2025", "2029-04-01").map((po) => po.id)).toEqual([KUG_2025]);
  });

  it("withdraws from an oral exam on the day before under the PO 2020, and six working days before under the PO 2025", () => {
    const days = (id: ProgrammeId, exam: string) => {
      const procedure = examProcedureOf(id);
      return procedure && (["written", "oral"] as const).map((form) => withdrawalDeadline(procedure, exam, form));
    };
    // Over a weekend, and over Easter 2027 (26 and 29 March).
    expect(days(KUG_2020, "2027-02-01")).toEqual(["2027-01-29", "2027-01-29"]);
    expect(days(KUG_2020, "2027-03-30")).toEqual(["2027-03-25", "2027-03-25"]);
    expect(days(KUG_2025, "2027-02-01")).toEqual(["2027-01-29", "2027-01-22"]);
    expect(days(KUG_2025, "2027-03-30")).toEqual(["2027-03-25", "2027-03-18"]);
  });
});

describe("M.A. Ethnologie", () => {
  it("takes Museum und Sammlungen instead of context, Importmodul and Writing ethnography", () => {
    for (const track of ["standard", "museum"]) expect(open(ETHNO, plan(ETHNO, track), track), track).toEqual([]);
    for (const code of ["ETH-MA-03", "ETH-MA-07"])
      expect(open(ETHNO, withAdditional(plan(ETHNO), code)), code).toHaveLength(1);
  });

  it("weighs the Prüfungsmodul 30 % and leaves the ungraded modules out", () => {
    const shared = [
      ["ETH-MA-01", 1.7],
      ["ETH-MA-02", 2.0],
      ["ETH-MA-04", 1.3],
      ["ETH-MA-06"],
      ["ETH-MA-08", 1.3],
    ] as const;
    // (15 · 1,7 + 12 · 2,0 + 15 · 1,3 + 15 · 2,3) / 57 = 103,5 / 57 = 1,8157…; 0,7 · 1,8157… + 0,3 · 1,3 = 1,6610….
    expect(grade(ETHNO, transcript(...shared, ["ETH-MA-03"], ["ETH-MA-07", 2.3]))).toBe(1.66);
    // (69 + 9 · 2,0 + 12 · 1,7 + 9 · 1,0) / 72 = 116,4 / 72 = 1,6166…; 1,1316… + 0,39 = 1,5216….
    expect(grade(ETHNO, transcript(...shared, ...MUSEUM), "museum")).toBe(1.52);
  });
});

describe("The three Masters of Ur- und Frühgeschichte", () => {
  it("replace methods and application by either Profillinie", () => {
    for (const track of ["standard", "digitalHumanities", "museum"]) {
      expect(open(UFG, plan(UFG, track), track), track).toEqual([]);
      expect(open(MEDIEVAL, plan(MEDIEVAL, track, "AdM_MA_5"), track), track).toEqual([]);
    }
    expect(open(UFG, withAdditional(plan(UFG), "UFG_MA_3"))).toEqual([["practice", "under"]]);
  });

  it("take one of the two history modules, and one Specialization per term in Archaeology", () => {
    expect(open(MEDIEVAL, plan(MEDIEVAL, "standard", "AdM_MA_5", "AdM_MA_6"))).toEqual([["history", "over"]]);
    expect(open(ARCHAEOLOGY, plan(ARCHAEOLOGY, "standard", "Arch-M.A. 3c", "Arch-M.A. 5a"))).toEqual([]);
    expect(open(ARCHAEOLOGY, plan(ARCHAEOLOGY, "standard", "Arch-M.A. 3a", "Arch-M.A. 3c"))).toEqual([
      ["specialisation1", "over"],
      ["specialisation2", "under"],
    ]);
  });

  it("weigh every graded module by its CP, the practice without a grade never", () => {
    const ufg = transcript(
      ["UFG_MA_1", 1.7],
      ["UFG_MA_2", 1.0],
      ["UFG_MA_3"],
      ["UFG_MA_4", 2.0],
      ["UFG_MA_5", 2.0],
      ["UFG_MA_6", 1.3],
      ["UFG_MA_7", 2.3],
      ["UFG_MA_8", 1.3],
      ["UFG_MA_9", 2.0],
      ["UFG_MA_10", 1.3],
    );
    // (12 · 7,3 + 6 · 3,0 + 6 · 1,3 + 12 · 2,0 + 30 · 1,3) / 108 = 176,4 / 108 = 1,6333….
    expect(grade(UFG, ufg)).toBe(1.63);
    // (87,6 + 47,4 + 39) / 108 = 1,6111….
    expect(grade(UFG, [...ufg, ...transcript(...MUSEUM)], "museum")).toBe(1.61);
    const medieval = transcript(
      ["AdM_MA_1", 1.7],
      ["AdM_MA_2", 1.0],
      ["AdM_MA_3"],
      ["AdM_MA_4", 2.0],
      ["AdM_MA_5", 2.0],
      ["AdM_MA_7", 1.3],
      ["AdM_MA_8", 2.3],
      ["AdM_MA_9", 1.3],
      ["AdM_MA_10", 2.0],
      ["AdM_MA_11", 1.0],
    );
    // (12 · 7,3 + 18 + 7,8 + 24 + 30 · 1,0) / 108 = 167,4 / 108 = 1,55.
    expect(grade(MEDIEVAL, medieval)).toBe(1.55);
    const archaeology = transcript(
      ["Arch-M.A. 1", 1.7],
      ["Arch-M.A. 2", 2.0],
      ["Arch-M.A. 3c", 1.3],
      ["Arch-M.A. 4", 1.3],
      ["Arch-M.A. 5c", 1.7],
      ["Arch-M.A. 6", 2.3],
      ["Arch-M.A. 7", 1.0],
      ["Arch-M.A. 8"],
      ["Arch-M.A. 9", 2.0],
      ["Arch-M.A. 10", 1.3],
      ["Arch-M.A. 11", 1.0],
    );
    // (6 · 8,3 + 12 · 6,3 + 30 · 1,0) / 108 = 155,4 / 108 = 1,4388….
    expect(grade(ARCHAEOLOGY, archaeology)).toBe(1.43);
  });
});
