/**
 * The Lehramt subject Geographie (B.Ed. and M.Ed., PO 2021) with invented students: a complete plan passes with and without the
 * thesis, the thesis is planned only where it is written, and a small transcript gives the Fachnote worked out by hand
 * (CP-weighted, one decimal cut, the thesis outside). Neither degree has an Orientierungsprüfung (AT B.Ed. § 6d foresees none;
 * the AT M.Ed. names none).
 */
import { describe, expect, it } from "vitest";
import bedJson from "../../../data/catalogs/bed-geographie-po2021.json";
import bscJson from "../../../data/catalogs/bsc-geographie-po2021.json";
import medJson from "../../../data/catalogs/med-geographie-po2021.json";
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

const bed = bedJson as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;
const bsc = bscJson as unknown as ProgrammeCatalog;

const planned = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);
const moduleOf = (catalog: ProgrammeCatalog, code: string) => {
  const found = catalog.modules.find((m) => m.code === code);
  if (!found) throw new Error(code);
  return found;
};

describe("B.Ed. Geographie, PO 2021", () => {
  const subject = [
    "GEO 12",
    "GEO 13",
    "GEO 21",
    "GEO 23",
    "GEO 24",
    "GEO 11",
    "GEO 31",
    "GEO 22",
    "GEO 63",
    "GEO 32",
    "GEO 33",
    "GEO 65",
    "GEO 66",
  ];

  it("passes a complete plan with 81 CP, or 87 with the Bachelorarbeit", () => {
    const without = planCheck(bed, planned(...subject), [], "withoutThesis");
    expect(without.ok).toBe(true);
    expect(total(without)).toBe(81);
    const withThesis = planCheck(bed, planned(...subject, "GEO 67"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(total(withThesis)).toBe(87);
  });

  it("plans the Bachelorarbeit only where it is written in Geographie", () => {
    expect(inPlan(bed, moduleOf(bed, "GEO 67"), undefined, "open")).toBe(false);
    expect(inPlan(bed, moduleOf(bed, "GEO 67"), undefined, "withThesis")).toBe(true);
  });

  it("shares the B.Sc. Geographie's modules with their facts", () => {
    expect(moduleOf(bed, "GEO 21")).toMatchObject({ title: moduleOf(bsc, "GEO 21").title, ects: 6, graded: true });
  });

  it("gives the Fachnote by CP with one decimal, without the thesis (BT § 8)", () => {
    const states = [passed("GEO 12", 2.0), passed("GEO 63", 1.3), passed("GEO 66", 1.7), passed("GEO 67", 1.0)];
    // (6 · 2,0 + 9 · 1,3 + 6 · 1,7) / 21 = 33,9 / 21 = 1,614…, cut to 1,6; GEO 67 counts only in the B.Ed. grade.
    expect(overallGrade(bed, states, "withThesis").grade).toBe(1.6);
  });

  it("has no Orientierungsprüfung", () => {
    const summary = ectsSummary(
      {
        catalog: bed,
        calendar,
        profile: profile({ track: "withoutThesis" }),
        modules: [passed("GEO 12", 2.0)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
  });
});

describe("M.Ed. Geographie, PO 2021", () => {
  const subject = ["GEO 79", "GEO 80", "GEO 34", "GEO 89", "GEO 43"];

  it("passes a complete plan with 28 CP, or 43 with the Masterarbeit", () => {
    expect(planCheck(med, planned(...subject), [], "withoutThesis").ok).toBe(true);
    const withThesis = planCheck(med, planned(...subject, "GEO 90"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(total(withThesis)).toBe(43);
  });

  it("gives the Fachnote by CP with one decimal, without the Masterarbeit (BT § 8)", () => {
    const states = [passed("GEO 79", 2.3), passed("GEO 89", 1.0), passed("GEO 34", 1.7), passed("GEO 90", 1.0)];
    // (6 · 2,3 + 4 · 1,0 + 6 · 1,7) / 16 = 28 / 16 = 1,75, cut to 1,7.
    expect(overallGrade(med, states, "withThesis").grade).toBe(1.7);
  });
});

describe("the M.Ed. Masterarbeit in Geographie", () => {
  it("asks the Schulpraxissemester passed next to the BT's own condition (AT M.Ed. § 15 S. 1 Nr. 4), as the AT asks of every subject", () => {
    for (const id of ["med-geographie-po2021"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/Schulpraxissemester bestanden$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("a B.Ed. of Geographie and Wirtschaftswissenschaft, the Bachelorarbeit in Geographie", () => {
  it("composes from the bundled parts and weighs the Fachnoten 43 % each and the thesis 5 % (AT § 21 Abs. 2), the Bildungswissenschaften missing or without a grade", () => {
    const degree = catalogOf({
      programme: "bed-geographie-po2021",
      parts: ["bed-geographie-po2021", "bed-wiwi-po2015"],
    });
    expect(degree.id.startsWith("bed2015:bed-geographie-po2021+bed-wiwi-po2015")).toBe(true);
    const states = [
      passed("GEO 12", 1.7),
      passed("GEO 13", 2.0),
      passed("GEO 67", 1.0),
      passed("L100", 2.0),
      passed("L101", 2.7),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Geographie (6 · 1,7 + 6 · 2,0) / 12 = 1,85, cut to 1,8. Wirtschaftswissenschaft (9 · 2,0 + 9 · 2,7) / 18 = 2,35, cut to 2,3.
    // (0,43 · 1,8 + 0,43 · 2,3 + 0,05 · 1,0) / 0,91 = 1,992, cut to 1,9: the weights scale to the parts with grades.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.8],
      [1, 2.3],
      ["thesis", 1],
    ]);
    expect(grade.grade).toBe(1.9);
  });
});
