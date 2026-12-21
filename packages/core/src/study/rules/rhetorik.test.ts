/**
 * B.A. Allgemeine Rhetorik as Hauptfach and Nebenfach, PO 2026 and PO 2023, with invented students: a complete plan passes, a
 * typical mistake fails, the Frist for the two Grundlagenmodule, the Besondere Teile's own retake deadlines, each part's
 * Fachnote and a composed degree's Gesamtnote worked out by hand.
 */
import { describe, expect, it } from "vitest";
import hf23Json from "../../../data/catalogs/hf-allgemeine-rhetorik-po2023.json";
import hf26Json from "../../../data/catalogs/hf-allgemeine-rhetorik-po2026.json";
import nf23Json from "../../../data/catalogs/nf-allgemeine-rhetorik-po2023.json";
import nf26Json from "../../../data/catalogs/nf-allgemeine-rhetorik-po2026.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText, titleModuleCode } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf26 = hf26Json as unknown as ProgrammeCatalog;
const nf26 = nf26Json as unknown as ProgrammeCatalog;
const hf23 = hf23Json as unknown as ProgrammeCatalog;
const nf23 = nf23Json as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
/** The 21 CP of überfachliche Kompetenzen, as courses of the Studium Professionale the student enters. */
const keySkills: OwnCourse[] = [
  { id: "1", title: "Stimmbildung", ects: 6, passed: true, block: "keySkills" },
  { id: "2", title: "Praktikum Pressestelle", ects: 15, passed: true, block: "keySkills" },
];
const orientationOf = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01")
    .orientation;

describe("B.A. Allgemeine Rhetorik, Hauptfach PO 2026", () => {
  const all = ["RHT_BA-01", "RHT_BA-02", "RHT_BA-03", "RHT_BA-04", "RHT_BA-05", "RHT_BA-06", "RHT_BA-07", "RHT_BA-08"];

  it("passes its eight modules and the überfachliche Kompetenzen, 120 CP, and fails without the latter", () => {
    const check = planCheck(hf26, all.map(planned), keySkills, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.reduce((total, b) => total + b.ects, 0)).toBe(120);
    expect(failing(planCheck(hf26, all.map(planned), keySkills.slice(0, 1), "standard"))).toEqual(["keySkills"]);
  });

  it("wants both Grundlagenmodule by the end of the fourth semester, a module deadline and no Orientierungsprüfung", () => {
    expect(orientationOf(hf26, [passed("RHT_BA-01", 2.0)])).toMatchObject({
      kind: "moduleDeadline",
      ects: 12,
      met: false,
    });
    expect(orientationOf(hf26, [passed("RHT_BA-01", 2.0), passed("RHT_BA-02", 1.7)])).toMatchObject({
      ects: 24,
      met: true,
    });
  });

  it("weighs the Prüfungsmodul 45 %, RHT_BA-02 and -05 10 % each and the mean of RHT_BA-01, -04, -06 and -07 35 %", () => {
    const transcript = [
      passed("RHT_BA-08", 1.3),
      passed("RHT_BA-02", 2.0),
      passed("RHT_BA-05", 1.7),
      passed("RHT_BA-01", 2.3),
      passed("RHT_BA-04", 1.0),
    ];
    // 0,45 · 1,3 + 0,1 · 2,0 + 0,1 · 1,7 + 0,35 · (12 · 2,3 + 9 · 1,0) / 21 = 0,585 + 0,2 + 0,17 + 0,61 = 1,565, cut to 1,56.
    expect(overallGrade(hf26, transcript, "standard", keySkills).grade).toBe(1.56);
  });

  it("dates both retakes earlier than the KRPO: the first semester after the failure, then the second", () => {
    const procedure = examProcedureOf("hf-allgemeine-rhetorik-po2026");
    expect(procedure?.retake).toMatchObject({ maxAttempts: 3, withinSemesters: [1, 2] });
    expect(examProcedureOf("nf-allgemeine-rhetorik-po2023")?.retake.withinSemesters).toEqual([1, 2]);
  });
});

describe("B.A. Allgemeine Rhetorik, Nebenfach PO 2026", () => {
  it("passes its six modules, 60 CP, and averages them by CP", () => {
    const codes = ["RHT_BA-11", "RHT_BA-12", "RHT_BA-13", "RHT_BA-14", "RHT_BA-15", "RHT_BA-16"];
    expect(planCheck(nf26, codes.map(planned), [], "standard").ok).toBe(true);
    const transcript = [passed("RHT_BA-11", 2.0), passed("RHT_BA-13", 1.3), passed("RHT_BA-14", 1.7)];
    // (9 · 2,0 + 12 · 1,3 + 12 · 1,7) / 33 = 54 / 33 = 1,6363…, cut to 1,63.
    expect(overallGrade(nf26, transcript, "standard").grade).toBe(1.63);
  });
});

describe("B.A. Allgemeine Rhetorik, PO 2023", () => {
  it("keeps its students until 31 March 2032 under codes of its own", () => {
    expect(studyRulesOf("hf-allgemeine-rhetorik-po2023")?.po.until).toBe("2032-03-31");
    expect(hf23.codePrefix).toBe("ARHT-");
    expect(hf23.modules.every((m) => m.code.startsWith("ARHT-"))).toBe(true);
  });

  it("weighs the Hauptfach's Prüfungsmodul 45 %, RHT_BA-9 20 %, -8 5 %, the Rhetorikum's and the Orientierungsprüfung's modules 15 % each", () => {
    const transcript = [
      passed("ARHT-RHT_BA-10", 1.0),
      passed("ARHT-RHT_BA-9", 2.0),
      passed("ARHT-RHT_BA-8", 1.3),
      passed("ARHT-RHT_BA-7", 1.7),
      passed("ARHT-RHT_BA-2", 2.3),
      passed("ARHT-RHT_BA-1", 4.0),
    ];
    // 0,45 · 1,0 + 0,2 · 2,0 + 0,05 · 1,3 + 0,15 · 1,7 + 0,15 · 2,3 = 1,515, cut to 1,51; RHT_BA-1 counts nowhere.
    expect(overallGrade(hf23, transcript, "standard", keySkills).grade).toBe(1.51);
  });

  it("weighs the Nebenfach's RHT_BA-17 50 %, -16 10 %, the Rhetorikum's and the Orientierungsprüfung's modules 20 % each", () => {
    const transcript = [
      passed("ARHT-RHT_BA-17", 1.3),
      passed("ARHT-RHT_BA-16", 2.0),
      passed("ARHT-RHT_BA-15", 1.7),
      passed("ARHT-RHT_BA-13", 2.7),
    ];
    // 0,5 · 1,3 + 0,1 · 2,0 + 0,2 · 1,7 + 0,2 · 2,7 = 1,73.
    expect(overallGrade(nf23, transcript, "standard").grade).toBe(1.73);
    expect(orientationOf(nf23, [passed("ARHT-RHT_BA-12", 2.0), passed("ARHT-RHT_BA-13", 2.0)])).toMatchObject({
      kind: "orientationExam",
      ects: 21,
      met: true,
    });
  });
});

describe("B.A. Allgemeine Rhetorik with Nebenfach BWL", () => {
  it("weighs the Hauptfach 99 against the Nebenfach's 60, cut to one decimal", () => {
    const degree = catalogOf({
      programme: "hf-allgemeine-rhetorik-po2026",
      parts: ["hf-allgemeine-rhetorik-po2026", "nf-bwl-po2023"],
    });
    expect(degree.rules.standard?.totalEcts).toBe(180);
    const transcript = [
      passed("RHT_BA-08", 1.3),
      passed("RHT_BA-02", 2.0),
      passed("RHT_BA-05", 1.7),
      passed("RHT_BA-01", 2.3),
      passed("RHT_BA-04", 1.0),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    // Hauptfach 1,56 (above); Nebenfach (6 · 2,3 + 6 · 1,7) / 12 = 2,0; (99 · 1,56 + 60 · 2,0) / 159 = 1,7260… → 1,7.
    const grade = overallGrade(degree, transcript, degree.undecidedTrack);
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.56, 2]);
    expect(grade.grade).toBe(1.7);
  });
});

describe("ILIAS titles with the codes the PO 2023 prints", () => {
  it("find the ARHT- module of the student's own catalog by the bare code, alone and in a degree, and PO 2026's by its own", () => {
    expect(catalogModuleInText(hf23, "RHT_BA-1 Einführung in die Rhetorik I (WS 2026/27)")?.code).toBe("ARHT-RHT_BA-1");
    expect(catalogModuleInText(hf23, "RHT_BA-10 Prüfungsmodul")?.code).toBe("ARHT-RHT_BA-10");
    expect(catalogModuleInText(nf23, "RHT_BA-13 Einführung in die Rhetorik II")?.code).toBe("ARHT-RHT_BA-13");
    const degree = catalogOf({
      programme: "hf-allgemeine-rhetorik-po2023",
      parts: ["hf-allgemeine-rhetorik-po2023", "nf-bwl-po2023"],
    });
    expect(titleModuleCode(degree, "RHT_BA-7 Moderne Rhetorik")).toBe("ARHT-RHT_BA-7");
    expect(catalogModuleInText(hf26, "RHT_BA-01 Einführung in die Rhetorik I")?.code).toBe("RHT_BA-01");
  });
});
