/**
 * Ägyptologie, Vorderasiatische Archäologie, the B.A. Sprachen, Geschichte und Kulturen des Nahen Ostens and the M.A.
 * Islamwissenschaft with invented students: a complete plan passes, a typical mistake fails, and a transcript gives the grade worked
 * out by hand, also composed with another's Nebenfach.
 */
import { describe, expect, it } from "vitest";
import { catalogOf, partOptions } from "../catalog/degree";
import { AOW_MF_2012 } from "../catalog/frames/aowMf2012";
import { IANES_2012 } from "../catalog/frames/ianes2012";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { withdrawalDeadline, retakeDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "./check";
import { completePlan, outOfTerm, ownCourses, transcript, unmet, withAdditional } from "./completePlans";
import { overallGrade } from "./grade";

const HF_EGYPT = "hf-aegyptologie-po2020";
const NF_EGYPT = "nf-aegyptologie-po2020";
const HF_VAA = "hf-vorderasiatische-archaeologie-po2020";
const NF_VAA = "nf-vorderasiatische-archaeologie-po2020";
const HF_SGKNO = "hf-sgkno-po2020";
const NF_SGKNO = "nf-sgkno-po2020";
const MA_ISLAM = "ma-islamwissenschaft-po2020";
const ALL = [HF_EGYPT, NF_EGYPT, HF_VAA, NF_VAA, HF_SGKNO, NF_SGKNO, MA_ISLAM] as const;

const grade = (id: ProgrammeId, states: ReturnType<typeof transcript>, track = "standard") =>
  overallGrade(bundledCatalog(id), states, track).grade;
const plan = (id: ProgrammeId, track = "standard") => completePlan(bundledCatalog(id), track);
const open = (id: ProgrammeId, states: ReturnType<typeof plan>, track = "standard", own = ownCourses({})) =>
  unmet(bundledCatalog(id), states, track, own);

const EGYPT = [
  ["ÄGY-BA-01", 1.7],
  ["ÄGY-BA-02", 2.0],
  ["ÄGY-BA-03", 2.3],
  ["ÄGY-BA-04", 1.3],
  ["ÄGY-BA-06", 2.0],
  ["ÄGY-BA-07", 2.7],
  ["ÄGY-BA-08", 1.7],
] as const;
const VAA = [
  ["VAA-BA-01", 1.7],
  ["VAA-BA-02", 2.0],
  ["VAA-BA-03", 2.3],
  ["VAA-BA-04", 1.3],
  ["VAA-BA-05", 1.0],
  ["VAA-BA-09", 3.0],
  ["VAA-BA-10", 1.7],
] as const;
const ISLAM = [
  ["ISL-BA-01", 2.0],
  ["ISL-BA-02", 1.7],
  ["ISL-BA-03"],
  ["ISL-BA-04", 1.3],
  ["ISL-BA-07", 1.0],
  ["ISL-BA-08", 2.0],
  ["ISL-BA-09"],
] as const;
const HF_EGYPT_GRADES = transcript(...EGYPT, ["ÄGY-BA-05", 1.0], ["ÄGY-BA-09", 1.3], ["ÄGY-BA-11", 1.0]);
const NF_VAA_GRADES = transcript(...VAA, ["VAA-BA-12", 2.0], ["VAA-BA-14", 2.0], ["VAA-BA-15", 1.3]);

it("are consistent catalogs, whose plans begin no module in a term it isn't offered in", () => {
  for (const id of ALL) {
    expect(catalogIssues(bundledCatalog(id)), id).toEqual([]);
    expect(outOfTerm(bundledCatalog(id)), id).toEqual([]);
  }
});

describe("Ägyptologie", () => {
  it("is complete with every module, and not in the Nebenfach without its second language", () => {
    expect(open(HF_EGYPT, plan(HF_EGYPT))).toEqual([]);
    expect(open(NF_EGYPT, plan(NF_EGYPT))).toEqual([]);
    expect(open(NF_EGYPT, withAdditional(plan(NF_EGYPT), "ÄGY-BA-03"))).toEqual([["languages", "under"]]);
  });

  it("weighs the Prüfungsmodul 30 % and the other graded modules by CP", () => {
    // (15 · 1,7 + 6 · 2,0 + 12 · 2,3 + 6 · 1,3 + 12 · 1,0 + 6 · 7,7) / 75 = 131,1 / 75 = 1,748; 0,7 · 1,748 + 0,3 · 1,0 = 1,5236.
    expect(grade(HF_EGYPT, HF_EGYPT_GRADES)).toBe(1.52);
    // (25,5 + 12 + 27,6 + 7,8 + 6 · 6,4 + 3 · 1,3) / 60 = 115,2 / 60 = 1,92.
    expect(grade(NF_EGYPT, transcript(...EGYPT, ["ÄGY-BA-09-NF", 1.3]))).toBe(1.92);
  });
});

describe("Vorderasiatische Archäologie", () => {
  it("needs 21 CP of überfachliche Kompetenzen in the Hauptfach, and two smaller modules in the Nebenfach", () => {
    expect(open(HF_VAA, plan(HF_VAA), "standard", ownCourses({ keySkills: 21 }))).toEqual([]);
    expect(open(HF_VAA, plan(HF_VAA), "standard", ownCourses({ keySkills: 15 }))).toEqual([["keySkills", "under"]]);
    expect(open(NF_VAA, plan(NF_VAA))).toEqual([]);
    expect(open(NF_VAA, withAdditional(plan(NF_VAA), "VAA-BA-15"))).toEqual([["subject", "under"]]);
  });

  it("weighs the Bachelorarbeit 20 % and the oral exam 10 %", () => {
    const hf = transcript(
      ...VAA,
      ["VAA-BA-06", 2.0],
      ["VAA-BA-07", 1.3],
      ["VAA-BA-08", 2.7],
      ["VAA-BA-11", 2.0],
      ["VAA-BA-12", 2.3],
      ["VAA-BA-13", 1.3],
    );
    // (6 · 10,3 + 9 · 1,3 + 12 · 2,7 + 3 · 3,0 + 6 · 1,7 + 12 · 2,0) / 78 = 149,1 / 78 = 1,9115…;
    // 0,7 · 1,9115… + 0,2 · 1,3 + 0,1 · 2,3 = 1,828….
    expect(grade(HF_VAA, hf)).toBe(1.82);
    // (6 · 8,3 + 3 · 3,0 + 6 · 1,7 + 9 · 2,0 + 6 · 2,0 + 6 · 1,3) / 60 = 106,8 / 60 = 1,78.
    expect(grade(NF_VAA, NF_VAA_GRADES)).toBe(1.78);
  });
});

describe("Sprachen, Geschichte und Kulturen des Nahen Ostens", () => {
  it("lets the Nebenfach go on with Arabic or begin a second language, each with 18 CP", () => {
    expect(open(HF_SGKNO, plan(HF_SGKNO), "standard", ownCourses({ keySkills: 21 }))).toEqual([]);
    for (const track of ["arabic", "secondLanguage"])
      expect(open(NF_SGKNO, plan(NF_SGKNO, track), track), track).toEqual([]);
    expect(open(NF_SGKNO, withAdditional(plan(NF_SGKNO, "secondLanguage"), "ISL-BA-12"), "secondLanguage")).toEqual([
      ["choice", "under"],
    ]);
  });

  it("weighs the Prüfungsmodul 20 % and leaves the modules without a grade out", () => {
    const hf = transcript(
      ...ISLAM,
      ["ISL-BA-05", 2.3],
      ["ISL-BA-06", 1.7],
      ["ISL-BA-10", 1.7],
      ["ISL-BA-11", 2.3],
      ["ISL-BA-12", 2.7],
      ["ISL-BA-14", 1.3],
    );
    // (6 · 5,0 + 9 · 4,0 + 6 · 3,0 + 9 · 6,7) / 75 = 144,3 / 75 = 1,924; 0,8 · 1,924 + 0,2 · 1,3 = 1,7992, cut to 1,79.
    expect(grade(HF_SGKNO, hf)).toBe(1.79);
    // (30 + 18 + 9 · 1,7) / 39 = 1,6230…; with the second language (30 + 18 + 9 · 5,0) / 48 = 1,9375.
    expect(grade(NF_SGKNO, transcript(...ISLAM, ["ISL-BA-10", 1.7], ["ISL-BA-13"]), "arabic")).toBe(1.62);
    expect(grade(NF_SGKNO, transcript(...ISLAM, ["ISL-BA-11", 2.3], ["ISL-BA-12", 2.7]), "secondLanguage")).toBe(1.93);
  });

  it("asks for 21 CP of überfachliche Kompetenzen before the thesis, as the general part does", () => {
    const admission = studyRulesOf("hf-sgkno-po2020")?.thesis?.admission;
    expect(admission?.wording).toContain("21 CP der überfachlichen Kompetenzen");
    expect(admission?.sources.map((source) => source.ref)).toEqual(["§ 10 Abs. 1", "§ 23 Nr. 4"]);
  });

  it("asks the Hauptfach for both Orientierungsprüfung modules of the first year and the Nebenfach for the Arabic ones", () => {
    const orientation = (id: ProgrammeId, track: string) => bundledCatalog(id).rules[track]?.orientation;
    expect(orientation(HF_SGKNO, "standard")).toMatchObject({ requiredEcts: 24, deadlineStudySemester: 3 });
    expect(orientation(NF_SGKNO, "arabic")).toMatchObject({
      modules: ["ISL-BA-07", "ISL-BA-08"],
      deadlineStudySemester: 3,
    });
  });
});

describe("M.A. Islamwissenschaft", () => {
  it("replaces two Schwerpunktmodule and the Projektmodul by the Profillinie Digital Humanities", () => {
    for (const track of ["standard", "digitalHumanities"])
      expect(open(MA_ISLAM, plan(MA_ISLAM, track), track), track).toEqual([]);
    const withoutPractice = withAdditional(plan(MA_ISLAM, "digitalHumanities"), "MA-DiHu-03");
    expect(open(MA_ISLAM, withoutPractice, "digitalHumanities")).toEqual([["digitalHumanities", "under"]]);
  });

  it("weighs the Prüfungsmodul 25 %", () => {
    const shared = [
      ["ISL-MA-01"],
      ["ISL-MA-02", 1.7],
      ["ISL-MA-03", 2.0],
      ["ISL-MA-06", 2.3],
      ["ISL-MA-08", 1.0],
      ["ISL-MA-10", 2.0],
      ["ISL-MA-11", 1.0],
    ] as const;
    // (9 · 10,0 + 6 · 2,0) / 60 = 1,7; 0,75 · 1,7 + 0,25 · 1,0 = 1,525.
    expect(grade(MA_ISLAM, transcript(...shared, ["ISL-MA-04", 1.3], ["ISL-MA-09", 1.7]))).toBe(1.52);
    // (9 · 7,0 + 6 · 2,0 + 9 · 1,3 + 12 · 1,7 + 9 · 1,0) / 72 = 116,1 / 72 = 1,6125; 0,75 · 1,6125 + 0,25 = 1,4593….
    const digital = transcript(...shared, ["MA-DiHu-01", 1.3], ["MA-DiHu-02", 1.7], ["MA-DiHu-03", 1.0]);
    expect(grade(MA_ISLAM, digital, "digitalHumanities")).toBe(1.45);
  });
});

describe("A degree of two subjects", () => {
  it("offers a Hauptfach every other Nebenfach of both institutes, never its own", () => {
    for (const [frame, hf, others, own] of [
      [IANES_2012, HF_EGYPT, [NF_VAA, NF_SGKNO], NF_EGYPT],
      [IANES_2012, HF_VAA, [NF_EGYPT, NF_SGKNO], NF_VAA],
      [AOW_MF_2012, HF_SGKNO, [NF_EGYPT, NF_VAA], NF_SGKNO],
    ] as const) {
      const minor = frame.slots.roles.find((slot) => slot.role === "minor");
      if (!minor) throw new Error(frame.id);
      const offered = partOptions(frame, minor, [hf]).map((part) => part.id);
      expect(offered, hf).toEqual(expect.arrayContaining([...others]));
      expect(offered, hf).not.toContain(own);
    }
  });

  it("weighs the Fachnoten five to three (AT § 29 Abs. 2)", () => {
    const degree = catalogOf({ programme: HF_EGYPT, parts: [HF_EGYPT, NF_VAA] });
    expect(catalogIssues(degree)).toEqual([]);
    const both = overallGrade(degree, [...HF_EGYPT_GRADES, ...NF_VAA_GRADES], "standard");
    expect(both.parts?.map((part) => part.mean)).toEqual([1.52, 1.78]);
    // (5 · 1,52 + 3 · 1,78) / 8 = 12,94 / 8 = 1,6175, cut to 1,61.
    expect(both.grade).toBe(1.61);
  });
});

it("withdraws one working day before a written and three before an oral exam, over a weekend and over Easter 2027", () => {
  for (const id of ALL) {
    const procedure = examProcedureOf(id);
    if (!procedure) throw new Error(id);
    const days = (exam: string) =>
      (["written", "oral"] as const).map((form) => withdrawalDeadline(procedure, exam, form));
    expect(days("2027-02-01"), id).toEqual(["2027-01-29", "2027-01-27"]);
    // Good Friday 26 March, Easter Monday 29 March.
    expect(days("2027-03-30"), id).toEqual(["2027-03-25", "2027-03-23"]);
    // Each retake by the semester after next, counted from the failed exam, and no fourth attempt.
    const retakes = [1, 2, 3].map((attempt) => retakeDeadline(procedure, "WS 2026/27", attempt));
    expect(retakes, id).toEqual(["WS 2027/28", "WS 2027/28", null]);
  }
});
