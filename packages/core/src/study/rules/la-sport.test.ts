/**
 * The Lehramt subject Sport (B.Ed. PO 2026 and PO 2015, M.Ed. PO 2018) with invented students: a complete plan passes with and
 * without the thesis, a module left open leaves its block short, small transcripts give the Fachnote worked out by hand (CP-weighted, TuP 7
 * ungraded, one decimal cut, the thesis outside), the modules both B.Ed. POs share are one module, and a composed B.Ed. Sport and
 * Wirtschaftswissenschaft gives the Gesamtnote. No Orientierungsprüfung (AT B.Ed. § 6d).
 */
import { describe, expect, it } from "vitest";
import bed2015Json from "../../../data/catalogs/bed-sport-po2015.json";
import bed2026Json from "../../../data/catalogs/bed-sport-po2026.json";
import med2018Json from "../../../data/catalogs/med-sport-po2018.json";
import { isModuleCode, moduleCodeInText } from "../../moduleCode";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { atMed } from "../regulations/lehramtSources";
import { studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { trackRules } from "./track";
import type { ProgrammeCatalog } from "./types";

const bed2015 = bed2015Json as unknown as ProgrammeCatalog;
const bed2026 = bed2026Json as unknown as ProgrammeCatalog;
const med2018 = med2018Json as unknown as ProgrammeCatalog;

const planned = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);
const be = (...numbers: number[]) => numbers.map((n) => `SPW-BE-${n}`);
const shared = be(3, 4, 5, 6, 7, 8, 9, 10, 11);
const earnedOf = (catalog: ProgrammeCatalog, codes: readonly string[]) =>
  ectsSummary(
    {
      catalog,
      calendar,
      profile: profile({ track: "withoutThesis" }),
      modules: codes.map((code) => passed(code, 2.0)),
      courses: [],
    },
    "2027-03-01",
  );

describe("B.Ed. Sport, PO 2026", () => {
  const subject = [...be(0, 1, 2), ...shared];

  it("passes a complete plan with 81 CP, or 87 with the Bachelorarbeit", () => {
    const without = planCheck(bed2026, planned(...subject), [], "withoutThesis");
    expect(failing(without)).toEqual([]);
    expect(total(without)).toBe(81);
    const withThesis = planCheck(bed2026, planned(...subject, "SPW-BE-12"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(total(withThesis)).toBe(87);
  });

  it("is short of 81 CP with TuP 7 still open, and asks a grade for TuP 2 but none for TuP 7", () => {
    // Every block is fixed, so a plan can't miss a choice: what a student gets wrong is a module left open.
    const summary = earnedOf(
      bed2026,
      subject.filter((code) => code !== "SPW-BE-10"),
    );
    expect(summary.earned).toBe(75);
    expect(summary.blocks.find((b) => b.block === "practice")).toMatchObject({ earned: 42, min: 48 });
    expect(
      overallGrade(bed2026, [passed("SPW-BE-5"), passed("SPW-BE-10"), passed("SPW-BE-11", 2.0)], "withoutThesis")
        .missing,
    ).toEqual(["SPW-BE-5"]);
  });

  it("gives the Fachnote by CP with one decimal, TuP 7 and the thesis outside (BT § 9)", () => {
    const states = [
      passed("SPW-BE-0", 2.0),
      passed("SPW-BE-3", 1.3),
      passed("SPW-BE-10"),
      passed("SPW-BE-11", 2.7),
      passed("SPW-BE-12", 1.0),
    ];
    // (4 · 2,0 + 12 · 1,3 + 9 · 2,7) / 25 = 47,9 / 25 = 1,916, cut to 1,9.
    expect(overallGrade(bed2026, states, "withThesis").grade).toBe(1.9);
  });

  it("has no Orientierungsprüfung", () => {
    const summary = ectsSummary(
      {
        catalog: bed2026,
        calendar,
        profile: profile({ track: "withoutThesis" }),
        modules: [passed("SPW-BE-0", 2.0)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
  });
});

describe("B.Ed. Sport, PO 2015", () => {
  it("passes a complete plan with 81 CP, or 87 with the Bachelorarbeit", () => {
    const subject = ["SPW-BE15-1", "SPW-BE15-2", ...shared];
    expect(failing(planCheck(bed2015, planned(...subject), [], "withoutThesis"))).toEqual([]);
    expect(total(planCheck(bed2015, planned(...subject, "SPW-BE-12"), [], "withThesis"))).toBe(87);
  });

  it("counts none of the PO 2026's natural science modules 0 to 2 for the PO 2015's Grundlagen", () => {
    const summary = earnedOf(bed2015, [...be(0, 1, 2), ...shared]);
    expect(summary.earned).toBe(69);
    expect(summary.blocks.find((b) => b.block === "science")).toMatchObject({ earned: 12, min: 24 });
  });

  it("gives the Fachnote by CP with one decimal (BT § 8)", () => {
    const states = [passed("SPW-BE15-1", 1.7), passed("SPW-BE-5", 2.3), passed("SPW-BE-10"), passed("SPW-BE-12", 1.0)];
    // (6 · 1,7 + 9 · 2,3) / 15 = 30,9 / 15 = 2,06, cut to 2,0.
    expect(overallGrade(bed2015, states, "withThesis").grade).toBe(2);
  });

  it("shares modules 3 to 12 with the PO 2026, with the same title, CP, grading and terms offered", () => {
    const facts = (catalog: ProgrammeCatalog, code: string) => {
      const m = catalog.modules.find((module) => module.code === code);
      return m && [m.title, m.ects, m.graded, m.offered];
    };
    for (const code of [...shared, "SPW-BE-12"]) expect(facts(bed2015, code), code).toEqual(facts(bed2026, code));
  });
});

describe("M.Ed. Sport, PO 2018", () => {
  const subject = ["SPW-ME-1", "SPW-ME-2", "SPW-ME-3", "SPW-ME-4", "SPW-ME-5"];

  it("passes a complete plan with 28 CP, or 43 with the Masterarbeit", () => {
    expect(failing(planCheck(med2018, planned(...subject), [], "withoutThesis"))).toEqual([]);
    const withThesis = planCheck(med2018, planned(...subject, "SPW-ME-6"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(total(withThesis)).toBe(43);
  });

  it("is short of 28 CP with the Methodische Vertiefung still open", () => {
    const summary = earnedOf(med2018, subject.slice(0, 4));
    expect(summary.earned).toBe(22);
    expect(summary.blocks.find((b) => b.block === "science")).toMatchObject({ earned: 12, min: 18 });
  });

  it("gives the Fachnote by CP with one decimal, the Masterarbeit outside (BT § 8)", () => {
    const states = [passed("SPW-ME-1", 1.0), passed("SPW-ME-4", 2.3), passed("SPW-ME-5", 3.0), passed("SPW-ME-6", 1.0)];
    // (5 · 1,0 + 6 · 2,3 + 6 · 3,0) / 17 = 36,8 / 17 = 2,164…, cut to 2,1.
    expect(overallGrade(med2018, states, "withThesis").grade).toBe(2.1);
  });

  it("admits to the Masterarbeit with SPW-ME-5 and the Schulpraxissemester passed (AT M.Ed. § 15 S. 1 Nr. 4 and 5)", () => {
    const admission = studyRulesOf("med-sport-po2018")?.thesis?.admission;
    expect(admission?.wording).toMatch(/bestandene Schulpraxissemester$/);
    expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
  });
});

describe("module codes", () => {
  it("knows every code of the three catalogs, and finds only the printed M.Ed. codes in text", () => {
    for (const catalog of [bed2015, bed2026, med2018]) {
      for (const m of catalog.modules) expect(isModuleCode(m.code), m.code).toBe(true);
    }
    expect(moduleCodeInText("SPW-ME-5 Methodische Vertiefung")).toBe("SPW-ME-5");
    // The B.Ed. codes are the catalogs' own, printed nowhere: a title carrying one is no evidence of the module.
    expect(moduleCodeInText("Klausur SPW-BE-12 Bachelorarbeit")).toBeNull();
    expect(moduleCodeInText("Grundlagen I (SPW-BE15-1)")).toBeNull();
  });
});

describe("composed B.Ed. Sport and Wirtschaftswissenschaft", () => {
  const ids: [string, string] = ["bed-sport-po2026", "bed-wiwi-po2015"];
  const degree = catalogOf({ programme: ids[0], parts: ids });
  const inSport = degree.tracks.find((t) => t.name === "Bachelorarbeit in Sport")?.id ?? "";

  it("passes Sport's blocks with the Bachelorarbeit in Sport", () => {
    const check = planCheck(degree, planned(...be(0, 1, 2), ...shared, "SPW-BE-12"), [], inSport);
    // The programme's own blocks keep their ids; the other parts' carry their catalog's id ("bed-wiwi-po2015:compulsory").
    expect(failing(check).filter((block) => !block.includes(":"))).toEqual([]);
    expect(failing(check)).toEqual(["bed-wiwi-po2015:businessElective"]);
  });

  it("weighs the two Fachnoten 43 : 43 and the Bachelorarbeit 5 while the Bildungswissenschaften have no grade", () => {
    const grade = overallGrade(
      degree,
      [passed("SPW-BE-11", 2.0), passed("SPW-BE-3", 1.0), passed("L100", 2.3), passed("SPW-BE-12", 1.7)],
      inSport,
    );
    // Sport (9 · 2,0 + 12 · 1,0) / 21 = 1,428… → 1,4; Wirtschaftswissenschaft 2,3; (43 · 1,4 + 43 · 2,3 + 5 · 1,7) / 91 = 167,6 / 91 = 1,841… → 1,8.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => p.mean)).toEqual([1.4, 2.3, 1.7]);
    expect(grade.grade).toBe(1.8);
  });

  it("caps the Vorleistungen Masterstudium at 24 CP for the degree, not Sport's 24 plus Wirtschaftswissenschaft's 22", () => {
    // BT IV B.Ed. § 1 Abs. 2 S. 1 (AmtlBek 19/2020 S. 366): up to 24 CP in both subjects and the Bildungswissenschaften together.
    for (const track of degree.tracks) expect(trackRules(degree, track.id).additionalMaxEcts, track.id).toBe(24);
  });
});
