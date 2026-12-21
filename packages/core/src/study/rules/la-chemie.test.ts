/**
 * The Lehramt subject Chemie (B.Ed. PO 2025 and PO 2015, M.Ed. PO 2018) with invented students: a complete plan passes with
 * and without the thesis, taking both PLA and ALAP fails, the M.Ed.'s track decides between IMC and VPC, and a small transcript
 * gives the Fachnote worked out by hand (CP-weighted, one decimal cut, the thesis outside, ALAP graded as the BT has it).
 */
import { describe, expect, it } from "vitest";
import bed2015Json from "../../../data/catalogs/bed-chemie-po2015.json";
import bed2025Json from "../../../data/catalogs/bed-chemie-po2025.json";
import medJson from "../../../data/catalogs/med-chemie-po2018.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { atMed } from "../regulations/lehramtSources";
import { studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { inPlan } from "./track";
import type { ProgrammeCatalog } from "./types";

const bed2025 = bed2025Json as unknown as ProgrammeCatalog;
const bed2015 = bed2015Json as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;

const planned = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);
const moduleOf = (catalog: ProgrammeCatalog, code: string) => {
  const found = catalog.modules.find((m) => m.code === code);
  if (!found) throw new Error(code);
  return found;
};

describe("B.Ed. Chemie, PO 2025", () => {
  const compulsory = ["ACLA1", "OCLA1", "PCLA1", "ACLA2", "OCLA2", "PCLA2", "FDCB1", "FDCB2"];

  it("passes a complete plan with PLA or, combined with Physik, ALAP: 81 CP, or 87 with the Bachelorarbeit", () => {
    expect(total(planCheck(bed2025, planned(...compulsory, "PLA"), [], "withoutThesis"))).toBe(81);
    expect(planCheck(bed2025, planned(...compulsory, "ALAP"), [], "withoutThesis").ok).toBe(true);
    expect(total(planCheck(bed2025, planned(...compulsory, "PLA", "BALA"), [], "withThesis"))).toBe(87);
  });

  it("fails with both PLA and ALAP", () => {
    expect(failing(planCheck(bed2025, planned(...compulsory, "PLA", "ALAP"), [], "withoutThesis"))).toEqual([
      ["physics", "over"],
    ]);
  });

  it("gives the Fachnote by CP with one decimal, ALAP in it and the thesis outside (BT § 11)", () => {
    const states = [passed("ACLA1", 2.0), passed("OCLA1", 1.7), passed("ALAP", 1.3), passed("BALA", 1.0)];
    // (15 · 2,0 + 12 · 1,7 + 6 · 1,3) / 33 = 58,2 / 33 = 1,763…, cut to 1,7; BALA counts only in the B.Ed. grade.
    expect(overallGrade(bed2025, states, "withThesis").grade).toBe(1.7);
  });

  it("grades ALAP in both POs, as the BT 2025 table does over the handbook (AT B.Ed. § 10 Abs. 6 S. 2)", () => {
    expect(moduleOf(bed2025, "ALAP").graded).toBe(true);
    expect(moduleOf(bed2015, "ALAP").graded).toBe(true);
  });

  it("offers OCLA1 and ACLA2 in the summer and OCLA2 in the winter only", () => {
    expect([bed2025, bed2015].map((c) => ["OCLA1", "ACLA2", "OCLA2"].map((code) => moduleOf(c, code).offered))).toEqual(
      [
        [["summer"], ["summer"], ["winter"]],
        [["summer"], ["summer"], ["winter"]],
      ],
    );
  });

  it("has no Orientierungsprüfung", () => {
    const summary = ectsSummary(
      {
        catalog: bed2025,
        calendar,
        profile: profile({ track: "withoutThesis" }),
        modules: [passed("ACLA1", 2.0)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
  });
});

describe("B.Ed. Chemie, PO 2015", () => {
  it("passes a complete plan with the single Fachdidaktik module FDCB", () => {
    const check = planCheck(
      bed2015,
      planned("ACLA1", "OCLA1", "PCLA1", "ACLA2", "OCLA2", "PCLA2", "FDCB", "PLA"),
      [],
      "withoutThesis",
    );
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(81);
  });

  it("marks the thesis admission unconfirmed: read from the 2025 handbook, none published for PO 2015", () => {
    expect(studyRulesOf("bed-chemie-po2015")?.thesis?.admission?.unconfirmed).toBe(true);
    expect(studyRulesOf("bed-chemie-po2025")?.thesis?.admission?.unconfirmed).toBeUndefined();
  });
});

describe("M.Ed. Chemie, PO 2018", () => {
  it("takes VPC without the Masterarbeit in Chemie and IMC with it (BT § 3 Abs. 2 S. 3)", () => {
    expect(planCheck(med, planned("FDCM", "CLAM", "VPC"), [], "withoutThesis").ok).toBe(true);
    const withThesis = planCheck(med, planned("FDCM", "CLAM", "IMC", "MALA"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(total(withThesis)).toBe(43);
    expect(inPlan(med, moduleOf(med, "IMC"), undefined, "withoutThesis")).toBe(false);
    expect(inPlan(med, moduleOf(med, "VPC"), undefined, "withThesis")).toBe(false);
    expect(inPlan(med, moduleOf(med, "VPC"), undefined, "withoutThesis")).toBe(true);
  });

  it("gives the Fachnote by CP with one decimal, without the Masterarbeit (BT § 8)", () => {
    const states = [passed("FDCM", 1.3), passed("CLAM", 2.0), passed("IMC", 1.7), passed("MALA", 1.0)];
    // (6 · 1,3 + 9 · 2,0 + 13 · 1,7) / 28 = 47,9 / 28 = 1,710…, cut to 1,7.
    expect(overallGrade(med, states, "withThesis").grade).toBe(1.7);
  });
});

describe("the M.Ed. Masterarbeit in Chemie", () => {
  it("asks the Schulpraxissemester passed next to the BT's own condition (AT M.Ed. § 15 S. 1 Nr. 4), as the AT asks of every subject", () => {
    for (const id of ["med-chemie-po2018"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/Schulpraxissemester bestanden$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("a B.Ed. of Chemie and Wirtschaftswissenschaft, the Bachelorarbeit in Chemie", () => {
  it("composes from the bundled parts and weighs the Fachnoten 43 % each and the thesis 5 % (AT § 21 Abs. 2), the Bildungswissenschaften missing or without a grade", () => {
    const degree = catalogOf({ programme: "bed-chemie-po2025", parts: ["bed-chemie-po2025", "bed-wiwi-po2015"] });
    expect(degree.id.startsWith("bed2015:bed-chemie-po2025+bed-wiwi-po2015")).toBe(true);
    const states = [
      passed("ACLA1", 2.0),
      passed("OCLA1", 1.7),
      passed("BALA", 1.0),
      passed("L100", 2.0),
      passed("L101", 2.7),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Chemie (15 · 2,0 + 12 · 1,7) / 27 = 1,866…, cut to 1,8. Wirtschaftswissenschaft (9 · 2,0 + 9 · 2,7) / 18 = 2,35, cut to 2,3.
    // (0,43 · 1,8 + 0,43 · 2,3 + 0,05 · 1,0) / 0,91 = 1,992, cut to 1,9: the weights scale to the parts with grades.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.8],
      [1, 2.3],
      ["thesis", 1],
    ]);
    expect(grade.grade).toBe(1.9);
  });
});
