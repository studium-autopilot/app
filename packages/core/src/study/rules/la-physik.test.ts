/**
 * The Lehramt subject Physik (B.Ed. PO 2025 and PO 2015, M.Ed. PO 2025 and PO 2018) with invented students: a complete plan
 * passes with and without the thesis, the thesis is planned only in its track, and a small transcript gives the Fachnote worked
 * out by hand (CP-weighted, one decimal cut, the thesis outside). PO 2015/2018's printed codes are found in a course title.
 */
import { describe, expect, it } from "vitest";
import bed2015Json from "../../../data/catalogs/bed-physik-po2015.json";
import bed2025Json from "../../../data/catalogs/bed-physik-po2025.json";
import med2018Json from "../../../data/catalogs/med-physik-po2018.json";
import med2025Json from "../../../data/catalogs/med-physik-po2025.json";
import { moduleCodeInText } from "../../moduleCode";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText } from "../catalog/lookup";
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
const med2025 = med2025Json as unknown as ProgrammeCatalog;
const med2018 = med2018Json as unknown as ProgrammeCatalog;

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

describe("B.Ed. Physik, PO 2025", () => {
  const all = ["101", "102", "103", "104", "105", "106", "107", "108"].map((n) => `PHY-BLP${n}`);

  it("passes a complete plan: 81 CP, or 87 with the Bachelorarbeit", () => {
    const without = planCheck(bed2025, planned(...all), [], "withoutThesis");
    expect(without.ok).toBe(true);
    expect(total(without)).toBe(81);
    expect(total(planCheck(bed2025, planned(...all, "PHY-BLP109"), [], "withThesis"))).toBe(87);
    expect(inPlan(bed2025, moduleOf(bed2025, "PHY-BLP109"), undefined, "withoutThesis")).toBe(false);
    expect(inPlan(bed2025, moduleOf(bed2025, "PHY-BLP109"), undefined, "withThesis")).toBe(true);
  });

  it("gives the Fachnote by CP with one decimal cut, without the thesis (BT § 8)", () => {
    const states = [passed("PHY-BLP104", 2.3), passed("PHY-BLP102", 1.3), passed("PHY-BLP109", 1.0)];
    // (12 · 2,3 + 6 · 1,3) / 18 = 35,4 / 18 = 1,966…, cut to 1,9.
    expect(overallGrade(bed2025, states, "withThesis").grade).toBe(1.9);
  });

  it("finds its modules in a course title by the catalog's code, PHY-BLP101 to PHY-BLP109 and PHY-MLP110 to PHY-MLP113", () => {
    for (const c of [bed2025, med2025]) {
      for (const { code } of c.modules)
        expect(catalogModuleInText(c, `${code} Seminar (WS 2026/27)`)?.code, code).toBe(code);
    }
  });

  it("has no Orientierungsprüfung", () => {
    const summary = ectsSummary(
      {
        catalog: bed2025,
        calendar,
        profile: profile({ track: "withoutThesis" }),
        modules: [passed("PHY-BLP101", 2.0)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
  });
});

describe("B.Ed. Physik, PO 2015", () => {
  it("passes a complete plan and finds its printed codes in a course title", () => {
    const check = planCheck(
      bed2015,
      planned("BLP01", "BLP02", "BLP03", "BLP04", "BLP05", "BLP06", "BLP07", "BLP08"),
      [],
      "withoutThesis",
    );
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(81);
    expect(moduleCodeInText("Physik Grundkurs 3 (BLP03)")).toBe("BLP03");
  });
});

describe("M.Ed. Physik", () => {
  it("passes a complete plan under PO 2025 and PO 2018: 28 CP, or 43 with the Masterarbeit", () => {
    expect(total(planCheck(med2025, planned("PHY-MLP110", "PHY-MLP111", "PHY-MLP112"), [], "withoutThesis"))).toBe(28);
    const withThesis = planCheck(
      med2025,
      planned("PHY-MLP110", "PHY-MLP111", "PHY-MLP112", "PHY-MLP113"),
      [],
      "withThesis",
    );
    expect(withThesis.ok).toBe(true);
    expect(total(withThesis)).toBe(43);
    expect(planCheck(med2018, planned("MLP10", "MLP11", "MLP12", "MLP13"), [], "withThesis").ok).toBe(true);
    expect(inPlan(med2018, moduleOf(med2018, "MLP13"), undefined, "withoutThesis")).toBe(false);
  });

  it("gives the Fachnote by CP with one decimal cut, without the Masterarbeit (BT § 8)", () => {
    const states = [
      passed("PHY-MLP110", 1.3),
      passed("PHY-MLP111", 2.0),
      passed("PHY-MLP112", 1.7),
      passed("PHY-MLP113", 1.0),
    ];
    // (12 · 1,3 + 10 · 2,0 + 6 · 1,7) / 28 = 45,8 / 28 = 1,635…, cut to 1,6.
    expect(overallGrade(med2025, states, "withThesis").grade).toBe(1.6);
  });
});

describe("the M.Ed. Masterarbeit in Physik", () => {
  it("asks the Schulpraxissemester passed next to the BT's own condition (AT M.Ed. § 15 S. 1 Nr. 4), in both POs", () => {
    for (const id of ["med-physik-po2018", "med-physik-po2025"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/Schulpraxissemester bestanden$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("a B.Ed. of Physik and Wirtschaftswissenschaft, the Bachelorarbeit in Physik", () => {
  it("composes from the bundled parts and weighs the Fachnoten 43 % each and the thesis 5 % (AT § 21 Abs. 2), the Bildungswissenschaften missing or without a grade", () => {
    const degree = catalogOf({ programme: "bed-physik-po2025", parts: ["bed-physik-po2025", "bed-wiwi-po2015"] });
    expect(degree.id.startsWith("bed2015:bed-physik-po2025+bed-wiwi-po2015")).toBe(true);
    const states = [
      passed("PHY-BLP104", 2.3),
      passed("PHY-BLP102", 1.3),
      passed("PHY-BLP109", 2.0),
      passed("L100", 2.0),
      passed("L101", 2.7),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Physik (12 · 2,3 + 6 · 1,3) / 18 = 1,966…, cut to 1,9. Wirtschaftswissenschaft (9 · 2,0 + 9 · 2,7) / 18 = 2,35, cut to 2,3.
    // (0,43 · 1,9 + 0,43 · 2,3 + 0,05 · 2,0) / 0,91 = 2,094…, cut to 2,0 (rounding would give 2,1): the weights scale to the
    // parts with grades.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.9],
      [1, 2.3],
      ["thesis", 2],
    ]);
    expect(grade.grade).toBe(2.0);
  });
});
