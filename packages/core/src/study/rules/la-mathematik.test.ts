/**
 * The Lehramt subject Mathematik (B.Ed. PO 2018 and 2026, M.Ed. PO 2018 and 2026) with invented students: a complete plan
 * passes with and without the thesis, a typical mistake fails, and a small transcript gives the Fachnote worked out by hand
 * (CP-weighted, one decimal cut, the thesis outside). Neither degree has an Orientierungsprüfung (AT B.Ed. § 6d foresees none;
 * the AT M.Ed. names none).
 */
import { describe, expect, it } from "vitest";
import bed2018Json from "../../../data/catalogs/bed-mathematik-po2018.json";
import bed2026Json from "../../../data/catalogs/bed-mathematik-po2026.json";
import med2018Json from "../../../data/catalogs/med-mathematik-po2018.json";
import med2026Json from "../../../data/catalogs/med-mathematik-po2026.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText } from "../catalog/lookup";
import { atMed } from "../regulations/lehramtSources";
import { studyRulesOf } from "../regulations/registry";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { inPlan } from "./track";
import type { ProgrammeCatalog } from "./types";

const bed2018 = bed2018Json as unknown as ProgrammeCatalog;
const bed2026 = bed2026Json as unknown as ProgrammeCatalog;
const med2018 = med2018Json as unknown as ProgrammeCatalog;
const med2026 = med2026Json as unknown as ProgrammeCatalog;

const planned = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const moduleOf = (catalog: ProgrammeCatalog, code: string) => {
  const found = catalog.modules.find((m) => m.code === code);
  if (!found) throw new Error(code);
  return found;
};
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);

describe("B.Ed. Mathematik, PO 2026", () => {
  const subject = [
    "MAT-10-10",
    "MAT-20-05",
    "MAT-20-06",
    "MAT-20-12",
    "MAT-20-13",
    "MAT-20-20",
    "MAT-80-01",
    "MAT-80-02",
  ];

  it("passes a complete plan with 81 CP, or 87 with the Bachelorarbeit", () => {
    const without = planCheck(bed2026, planned(...subject), [], "withoutThesis");
    expect(failing(without)).toEqual([]);
    expect(total(without)).toBe(81);
    const withThesis = planCheck(bed2026, planned(...subject, "MAT-30-40"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(total(withThesis)).toBe(87);
  });

  it("plans the Bachelorarbeit only where it is written in Mathematik, and counts it nowhere else", () => {
    expect(inPlan(bed2026, moduleOf(bed2026, "MAT-30-40"), undefined, "open")).toBe(false);
    expect(inPlan(bed2026, moduleOf(bed2026, "MAT-30-40"), undefined, "withoutThesis")).toBe(false);
    expect(inPlan(bed2026, moduleOf(bed2026, "MAT-30-40"), undefined, "withThesis")).toBe(true);
    expect(total(planCheck(bed2026, planned(...subject, "MAT-30-40"), [], "withoutThesis"))).toBe(81);
  });

  it("gives the Fachnote by CP with one decimal, without the thesis (BT § 10)", () => {
    const states = [
      passed("MAT-10-10", 2.0),
      passed("MAT-20-05", 1.3),
      passed("MAT-20-12", 3.0),
      passed("MAT-80-01", 1.0),
      passed("MAT-30-40", 1.0),
    ];
    // (27 · 2,0 + 13,5 · 1,3 + 9 · 3,0 + 3 · 1,0) / 52,5 = 101,55 / 52,5 = 1,934…, cut to 1,9; MAT-30-40 counts only in the B.Ed. grade.
    expect(overallGrade(bed2026, states, "withThesis").grade).toBe(1.9);
  });

  it("has no Orientierungsprüfung", () => {
    const summary = ectsSummary(
      {
        catalog: bed2026,
        calendar,
        profile: profile({ track: "withoutThesis" }),
        modules: [passed("MAT-10-10", 2.0)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
  });
});

describe("B.Ed. Mathematik, PO 2018", () => {
  const subject = [
    "MAT-10-10",
    "MAT-10-11",
    "MAT-20-11",
    "MAT-20-12",
    "MAT-20-20",
    "MAT-50-01",
    "MAT-20-03",
    "MAT-80-01",
    "MAT-80-02",
  ];

  it("passes a complete plan with 81 CP, or 87 with the Bachelorarbeit", () => {
    expect(total(planCheck(bed2018, planned(...subject), [], "withoutThesis"))).toBe(81);
    expect(planCheck(bed2018, planned(...subject), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(bed2018, planned(...subject, "MAT-30-40"), [], "withThesis").ok).toBe(true);
  });

  it("plans MAT-10-11 whole in the 3rd semester and MAT-20-20 in the 4th, as the handbook's plan does", () => {
    const plan = bed2018.rules.withoutThesis?.modelPlan ?? [];
    const at = (code: string) =>
      plan.filter((e) => e.kind === "module" && e.code === code).map((e) => [e.studySemester, e.ects]);
    expect(at("MAT-10-11")).toEqual([[3, 6]]);
    expect(at("MAT-20-20")).toEqual([[4, 3]]);
    expect(moduleOf(bed2018, "MAT-20-20").recommendedSemester).toBe(4);
  });

  it("gives the Fachnote by CP with one decimal (BT § 8)", () => {
    // (27 · 2,3 + 6 · 1,7 + 9 · 3,0) / 42 = 99,3 / 42 = 2,364…, cut to 2,3.
    expect(
      overallGrade(
        bed2018,
        [passed("MAT-10-10", 2.3), passed("MAT-10-11", 1.7), passed("MAT-20-11", 3.0)],
        "withoutThesis",
      ).grade,
    ).toBe(2.3);
  });
});

describe("M.Ed. Mathematik, PO 2026", () => {
  const subject = ["MAT-40-51", "MAT-40-52", "MAT-40-53", "MAT-80-03"];

  it("passes a complete plan with 28 CP, or 43 with the Masterarbeit", () => {
    expect(planCheck(med2026, planned(...subject), [], "withoutThesis").ok).toBe(true);
    const withThesis = planCheck(med2026, planned(...subject, "MAT-40-54"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(withThesis.blocks.map((b) => [b.block, b.ects])).toEqual([
      ["subject", 22],
      ["didactics", 6],
      ["thesis", 15],
    ]);
  });

  it("gives the Fachnote by CP with one decimal, without the Masterarbeit (BT § 12)", () => {
    const states = [
      passed("MAT-40-51", 1.7),
      passed("MAT-40-52", 2.3),
      passed("MAT-40-53", 1.0),
      passed("MAT-80-03", 2.0),
      passed("MAT-40-54", 1.0),
    ];
    // (9 · 1,7 + 9 · 2,3 + 4 · 1,0 + 6 · 2,0) / 28 = 52 / 28 = 1,857…, cut to 1,8.
    expect(overallGrade(med2026, states, "withThesis").grade).toBe(1.8);
  });
});

describe("M.Ed. Mathematik, PO 2018", () => {
  const subject = ["MAT-20-02", "MEDMAT-MAT-40-51", "MEDMAT-MAT-40-52", "MAT-80-03"];

  it("passes a complete plan with 28 CP, or 43 with the Masterarbeit", () => {
    expect(planCheck(med2018, planned(...subject), [], "withoutThesis").ok).toBe(true);
    expect(total(planCheck(med2018, planned(...subject, "MEDMAT-MAT-40-53"), [], "withThesis"))).toBe(43);
  });

  it("gives the Fachnote by CP with one decimal (BT § 8)", () => {
    // (9 · 1,3 + 9 · 3,0) / 18 = 38,7 / 18 = 2,15, cut to 2,1; the Masterarbeit counts only in the M.Ed. grade.
    expect(
      overallGrade(
        med2018,
        [passed("MEDMAT-MAT-40-51", 1.3), passed("MAT-20-02", 3.0), passed("MEDMAT-MAT-40-53", 1.0)],
        "withThesis",
      ).grade,
    ).toBe(2.1);
  });

  it("finds by the printed code the module of the student's own PO: MAT-40-53 is PO 2018's Masterarbeit, PO 2026's seminar", () => {
    expect(catalogModuleInText(med2018, "MAT-40-53 Masterarbeit")?.code).toBe("MEDMAT-MAT-40-53");
    expect(catalogModuleInText(med2026, "MAT-40-53 Seminar")?.title).toBe("Seminar Vertiefung Mathematik");
    expect(catalogModuleInText(med2018, "MAT-40-52 Seminar")?.title).toBe("Seminar Vertiefung Mathematik");
  });
});

describe("the M.Ed. Masterarbeit in Mathematik", () => {
  it("asks the Schulpraxissemester passed next to the BT's modules (AT M.Ed. § 15 S. 1 Nr. 4), in both POs", () => {
    for (const id of ["med-mathematik-po2018", "med-mathematik-po2026"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/und das Schulpraxissemester bestanden$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("a B.Ed. of Mathematik and Wirtschaftswissenschaft, the Bachelorarbeit in Mathematik", () => {
  it("composes from the bundled parts and weighs the Fachnoten 43 % each and the thesis 5 % (AT § 21 Abs. 2), the Bildungswissenschaften missing or without a grade", () => {
    const degree = catalogOf({
      programme: "bed-mathematik-po2026",
      parts: ["bed-mathematik-po2026", "bed-wiwi-po2015"],
    });
    expect(degree.id.startsWith("bed2015:bed-mathematik-po2026+bed-wiwi-po2015")).toBe(true);
    const states = [
      passed("MAT-10-10", 2.0),
      passed("MAT-20-12", 1.3),
      passed("MAT-30-40", 1.0),
      passed("L100", 2.0),
      passed("L101", 2.7),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Mathematik (27 · 2,0 + 9 · 1,3) / 36 = 1,825, cut to 1,8. Wirtschaftswissenschaft (9 · 2,0 + 9 · 2,7) / 18 = 2,35, cut to 2,3.
    // (0,43 · 1,8 + 0,43 · 2,3 + 0,05 · 1,0) / 0,91 = 1,992, cut to 1,9: the weights scale to the parts with grades.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.8],
      [1, 2.3],
      ["thesis", 1],
    ]);
    expect(grade.grade).toBe(1.9);
  });
});
