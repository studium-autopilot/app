/**
 * The Lehramt subject Biologie (B.Ed. PO 2024 and PO 2015, M.Ed. PO 2024) with invented students: a complete plan passes with
 * and without the thesis, taking both Chemie and Biochemie fails, and a small transcript gives the Fachnote worked out by hand
 * (CP-weighted, one decimal cut, the thesis and ungraded modules outside). Neither degree has an Orientierungsprüfung.
 */
import { describe, expect, it } from "vitest";
import bed2015Json from "../../../data/catalogs/bed-biologie-po2015.json";
import bed2024Json from "../../../data/catalogs/bed-biologie-po2024.json";
import medJson from "../../../data/catalogs/med-biologie-po2024.json";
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

const bed2024 = bed2024Json as unknown as ProgrammeCatalog;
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

describe("B.Ed. Biologie, PO 2024", () => {
  const compulsory = [
    "Bio-BMZ",
    "Bio-BPT",
    "Bio-FD1",
    "Bio-BOT",
    "Bio-ZOO",
    "Bio-GMB",
    "Bio-MIB",
    "Bio-HUB",
    "Bio-TPH",
    "Bio-EBL",
    "Bio-FD2",
  ];

  it("passes a complete plan with Biochemie, 81 CP or 87 with the Bachelorarbeit", () => {
    const without = planCheck(bed2024, planned(...compulsory, "Bio-BCH"), [], "withoutThesis");
    expect(without.ok).toBe(true);
    expect(total(without)).toBe(81);
    expect(total(planCheck(bed2024, planned(...compulsory, "Bio-BCH", "Bio-BED"), [], "withThesis"))).toBe(87);
  });

  it("fails with both Chemie and Biochemie, and plans the thesis only in its track", () => {
    expect(failing(planCheck(bed2024, planned(...compulsory, "Bio-CHE", "Bio-BCH"), [], "withoutThesis"))).toEqual([
      ["chemistry", "over"],
    ]);
    expect(inPlan(bed2024, moduleOf(bed2024, "Bio-BED"), undefined, "open")).toBe(false);
    expect(inPlan(bed2024, moduleOf(bed2024, "Bio-BED"), undefined, "withThesis")).toBe(true);
  });

  it("gives the Fachnote by CP with one decimal, without the thesis (BT § 8)", () => {
    const states = [passed("Bio-BMZ", 2.0), passed("Bio-EBL", 1.7), passed("Bio-BCH", 2.7), passed("Bio-BED", 1.0)];
    // (6 · 2,0 + 9 · 1,7 + 9 · 2,7) / 24 = 51,6 / 24 = 2,15, cut to 2,1; Bio-BED counts only in the B.Ed. grade.
    expect(overallGrade(bed2024, states, "withThesis").grade).toBe(2.1);
  });

  it("has no Orientierungsprüfung", () => {
    const summary = ectsSummary(
      {
        catalog: bed2024,
        calendar,
        profile: profile({ track: "withoutThesis" }),
        modules: [passed("Bio-BMZ", 2.0)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
  });
});

describe("B.Ed. Biologie, PO 2015", () => {
  const compulsory = [
    "Bio101",
    "Bio121",
    "Bio139",
    "Bio104",
    "Bio122",
    "Bio111",
    "Bio126",
    "Bio125",
    "Bio127",
    "Bio140",
  ];

  it("passes a complete plan with Chemie, 81 CP or 87 with the Bachelorarbeit", () => {
    expect(planCheck(bed2015, planned(...compulsory, "Bio106"), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(bed2015, planned(...compulsory, "Bio106", "Bio143"), [], "withThesis").ok).toBe(true);
  });

  it("plans Chemie or Biochemie in the 6th semester, as the 2015 handbook's plan does, and 15 CP in the 1st", () => {
    const plan = bed2015.rules.withoutThesis?.modelPlan ?? [];
    expect(plan.filter((e) => e.kind !== "module").map((e) => e.studySemester)).toEqual([6]);
    expect(plan.filter((e) => e.studySemester === 1).reduce((sum, e) => sum + e.ects, 0)).toBe(15);
  });

  it("gives the Fachnote by CP with one decimal (BT § 8)", () => {
    // (12 · 1,3 + 6 · 3,0) / 18 = 33,6 / 18 = 1,866…, cut to 1,8.
    expect(overallGrade(bed2015, [passed("Bio126", 1.3), passed("Bio140", 3.0)], "withoutThesis").grade).toBe(1.8);
  });
});

describe("M.Ed. Biologie, PO 2024", () => {
  const subject = ["Bio-EXL", "Bio-BNE", "Bio-VTM", "Bio-FD3"];

  it("passes a complete plan with 28 CP, or 43 with the Masterarbeit", () => {
    expect(planCheck(med, planned(...subject), [], "withoutThesis").ok).toBe(true);
    expect(total(planCheck(med, planned(...subject, "Bio-MED"), [], "withThesis"))).toBe(43);
  });

  it("gives the Fachnote from the graded modules only, without the Masterarbeit (BT § 8)", () => {
    const states = [
      passed("Bio-EXL"),
      passed("Bio-FD3"),
      passed("Bio-BNE", 2.0),
      passed("Bio-VTM", 1.3),
      passed("Bio-MED", 1.0),
    ];
    // Bio-EXL and Bio-FD3 are ungraded: (3 · 2,0 + 15 · 1,3) / 18 = 25,5 / 18 = 1,416…, cut to 1,4.
    expect(overallGrade(med, states, "withThesis").grade).toBe(1.4);
  });
});

describe("the M.Ed. Masterarbeit in Biologie", () => {
  it("asks the Schulpraxissemester passed next to the BT's own condition (AT M.Ed. § 15 S. 1 Nr. 4), as the AT asks of every subject", () => {
    for (const id of ["med-biologie-po2024"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/Schulpraxissemester bestanden$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("a B.Ed. of Biologie and Wirtschaftswissenschaft, the Bachelorarbeit in Biologie", () => {
  it("composes from the bundled parts and weighs the Fachnoten 43 % each and the thesis 5 % (AT § 21 Abs. 2), the Bildungswissenschaften missing or without a grade", () => {
    const degree = catalogOf({ programme: "bed-biologie-po2024", parts: ["bed-biologie-po2024", "bed-wiwi-po2015"] });
    expect(degree.id.startsWith("bed2015:bed-biologie-po2024+bed-wiwi-po2015")).toBe(true);
    const states = [
      passed("Bio-BMZ", 2.0),
      passed("Bio-GMB", 1.7),
      passed("Bio-BED", 1.0),
      passed("L100", 2.0),
      passed("L101", 2.7),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Biologie (6 · 2,0 + 9 · 1,7) / 15 = 1,82, cut to 1,8. Wirtschaftswissenschaft (9 · 2,0 + 9 · 2,7) / 18 = 2,35, cut to 2,3.
    // (0,43 · 1,8 + 0,43 · 2,3 + 0,05 · 1,0) / 0,91 = 1,992, cut to 1,9: the weights scale to the parts with grades.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.8],
      [1, 2.3],
      ["thesis", 1],
    ]);
    expect(grade.grade).toBe(1.9);
  });
});
