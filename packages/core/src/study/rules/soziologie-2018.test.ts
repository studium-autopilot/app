/**
 * B.A. Soziologie PO 2018 as Hauptfach and Nebenfach under the department's own general part of 2018, with invented students: a
 * complete plan passes, a typical mistake fails, each part's Fachnote is worked out by hand from the Besonderer Teil (§ 11), and the
 * Orientierungsprüfung is So-B1 by FS 3. Composed with the KRPO Nebenfach BWL, the degree weighs the Hauptfach twice (AT § 33).
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-soziologie-po2018.json";
import nfJson from "../../../data/catalogs/nf-soziologie-po2018.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText, titleModuleCode } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const summary = (catalog: ProgrammeCatalog, modules: readonly ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01");

describe("B.A. Soziologie Hauptfach, PO 2018", () => {
  const subject = [
    "SOZ18-So-B1",
    "So-B2",
    "So-B3.1",
    "So-B3.2",
    "So-B4.1",
    "SOZ18-So-B4.2",
    "So-B4.3",
    "So-B5.1",
    "So-B5.2",
  ];
  const all = [...subject, "So-B6", "So-B7", "So-B8"];

  it("passes a complete plan of 120 CP: the subject modules, Berufspraktikum, So-B7 and the Prüfungsmodul", () => {
    const check = planCheck(hf, all.map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan that takes the Berufspraktikum as a Zusatzleistung, which the Besonderer Teil doesn't allow", () => {
    const check = planCheck(hf, asAdditional(all.map(planned), "So-B6"), [], "standard");
    expect(failing(check)).toEqual([["praktikum", "under"]]);
  });

  it("weights the Prüfungsmodul 25 % and the other graded modules 75 % by CP, without So-B6 and So-B7 (BT § 11 (1))", () => {
    const grades: [string, number][] = [
      ["SOZ18-So-B1", 2.0],
      ["So-B2", 1.7],
      ["So-B3.1", 2.3],
      ["So-B3.2", 1.3],
      ["So-B4.1", 2.7],
      ["SOZ18-So-B4.2", 1.0],
      ["So-B4.3", 2.0],
      ["So-B5.1", 3.0],
      ["So-B5.2", 1.7],
    ];
    const transcript = [
      ...grades.map(([code, grade]) => passed(code, grade)),
      passed("So-B6"),
      passed("So-B7"),
      passed("So-B8", 1.3),
    ];
    // 12 · 2,0 + 12 · 1,7 + 6 · 2,3 + 6 · 1,3 + 6 · 2,7 + 9 · 1,0 + 9 · 2,0 + 6 · 3,0 + 12 · 1,7 = 147,6; 147,6 / 78 = 1,8923…
    // 0,75 · 1,8923… + 0,25 · 1,3 = 1,4192… + 0,325 = 1,7442…, cut to 1,74 (BT § 11 (3) with AT § 17 (3) S. 2).
    expect(overallGrade(hf, transcript, "standard").grade).toBe(1.74);
  });

  it("has an Orientierungsprüfung of So-B1 by FS 3 and the 2018 general part's exam rules", () => {
    expect(summary(hf, [passed("So-B2", 2.0)]).orientation).toMatchObject({ ects: 0, required: 12, met: false });
    expect(summary(hf, [passed("SOZ18-So-B1", 2.0)]).orientation).toMatchObject({ ects: 12, met: true });
    expect(examProcedureOf("hf-soziologie-po2018")).toMatchObject({
      id: "soz-ba2018",
      withdrawal: { writtenWorkingDays: 1, oralWorkingDays: 6 },
    });
    // § 24 (2): the second retake by the second semester after the one the first was due in, the fourth after the failed exam.
    expect(examProcedureOf("hf-soziologie-po2018")?.retake).toMatchObject({ maxAttempts: 3, withinSemesters: [2, 4] });
    expect(examProcedureOf("hf-soziologie-po2018")?.retake.fromPrevious).toBeUndefined();
    expect(studyRulesOf("hf-soziologie-po2018")?.po).toMatchObject({ name: "PO 2018", until: "2028-09-30" });
  });
});

describe("B.A. Soziologie Nebenfach, PO 2018", () => {
  const modules = ["SOZ18-So-B1", "So-B2", "So-B3.1", "So-B4.1", "So-B5.1", "So-B5.2", "So-BN6"];

  it("passes a complete plan of its seven modules", () => {
    const check = planCheck(nf, modules.map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan that takes So-BN6 as a Zusatzleistung", () => {
    expect(failing(planCheck(nf, asAdditional(modules.map(planned), "So-BN6"), [], "standard"))).toEqual([
      ["pflicht", "under"],
    ]);
  });

  it("takes the CP-weighted mean of all its modules (BT § 11 (2)); So-B4.1 is graded here", () => {
    const grades: [string, number][] = [
      ["SOZ18-So-B1", 2.0],
      ["So-B2", 1.7],
      ["So-B3.1", 2.3],
      ["So-B4.1", 2.7],
      ["So-B5.1", 3.0],
      ["So-B5.2", 1.7],
      ["So-BN6", 1.0],
    ];
    // 12 · 2,0 + 12 · 1,7 + 6 · 2,3 + 6 · 2,7 + 6 · 3,0 + 12 · 1,7 + 6 · 1,0 = 118,8; 118,8 / 60 = 1,98.
    expect(
      overallGrade(
        nf,
        grades.map(([code, grade]) => passed(code, grade)),
        "standard",
      ).grade,
    ).toBe(1.98);
  });

  it("has the same Orientierungsprüfung and exam rules", () => {
    expect(summary(nf, [passed("SOZ18-So-B1", 2.3)]).orientation).toMatchObject({ ects: 12, required: 12, met: true });
    expect(examProcedureOf("nf-soziologie-po2018")?.id).toBe("soz-ba2018");
  });
});

describe("B.A. with Hauptfach Soziologie PO 2018 and Nebenfach BWL (frame soz2018 with a KRPO Nebenfach)", () => {
  const degree = catalogOf({ programme: "hf-soziologie-po2018", parts: ["hf-soziologie-po2018", "nf-bwl-po2023"] });

  it("composes into one 180-CP degree whose Hauptfach weighs twice the Nebenfach (AT § 33 (1) S. 2)", () => {
    expect(degree.id).toBe("soz2018:hf-soziologie-po2018+nf-bwl-po2023");
    const rules = degree.rules.standard as TrackRules;
    expect(rules.totalEcts).toBe(180);
    expect(rules.grade.parts?.map((p) => p.weight)).toEqual([2, 1]);
    expect(catalogIssues(degree)).toEqual([]);
  });

  it("forms the Gesamtnote from both Fachnoten, cut to two decimals", () => {
    const transcript = [
      passed("SOZ18-So-B1", 2.0),
      passed("So-B2", 1.7),
      passed("So-B8", 1.3),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    const grade = overallGrade(degree, transcript, "standard");
    // Hauptfach: (12 · 2,0 + 12 · 1,7) / 24 = 1,85; 0,75 · 1,85 + 0,25 · 1,3 = 1,7125 → 1,71.
    // Nebenfach BWL: (6 · 2,3 + 6 · 1,7) / 12 = 2,00. (2 · 1,71 + 1 · 2,00) / 3 = 1,8066… → 1,80.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.71, 2]);
    expect(grade.grade).toBe(1.8);
  });
});

describe("course titles of a PO 2018 student", () => {
  const degree = catalogOf({ programme: "hf-soziologie-po2018", parts: ["hf-soziologie-po2018", "nf-bwl-po2023"] });

  it("finds a shared code's module", () => {
    expect(catalogModuleInText(degree, "So-B2 Methoden der empirischen Sozialforschung")?.code).toBe("So-B2");
  });

  it("finds the prefixed PO 2018 module by the code its handbook prints (codePrefix SOZ18-), never PO 2023's", () => {
    const title = "So-B1 Einführung in die Soziologie (Vorlesung)";
    expect(catalogModuleInText(degree, title)?.code).toBe("SOZ18-So-B1");
    expect(titleModuleCode(degree, title)).toBe("SOZ18-So-B1");
    expect(catalogModuleInText(degree, "So-B4.2 Mikrosoziologie")?.code).toBe("SOZ18-So-B4.2");
  });
});
