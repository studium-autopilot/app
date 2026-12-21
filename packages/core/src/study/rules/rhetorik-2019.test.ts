/**
 * B.A. Allgemeine Rhetorik PO 2019 under Rhetorik's own AT of 2012, Hauptfach and Nebenfach, with invented students: a complete
 * plan passes, the Orientierungsprüfung by the third semester, the AT's exam rules, each part's Fachnote and a composed degree's
 * Gesamtnote (Hauptfach ×5, Nebenfach ×3) worked out by hand.
 */
import { describe, expect, it } from "vitest";
import hf19Json from "../../../data/catalogs/hf-allgemeine-rhetorik-po2019.json";
import nf19Json from "../../../data/catalogs/nf-allgemeine-rhetorik-po2019.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText, titleModuleCode } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf19 = hf19Json as unknown as ProgrammeCatalog;
const nf19 = nf19Json as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const keySkills: OwnCourse[] = [
  { id: "1", title: "Stimmbildung", ects: 6, passed: true, block: "keySkills" },
  { id: "2", title: "Praktikum Pressestelle", ects: 15, passed: true, block: "keySkills" },
];
const summaryOf = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01");

describe("B.A. Allgemeine Rhetorik PO 2019, Hauptfach", () => {
  const all = Array.from({ length: 10 }, (_, i) => `ARHT-RHT_BA-${i + 1}`);

  it("passes its ten modules and the überfachliche Kompetenzen, 120 CP, and fails without the latter", () => {
    const check = planCheck(hf19, all.map(planned), keySkills, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.reduce((total, b) => total + b.ects, 0)).toBe(120);
    expect(failing(planCheck(hf19, all.map(planned), [], "standard"))).toEqual(["keySkills"]);
  });

  it("keeps its students until 30 September 2028 under the AT of 2012", () => {
    expect(studyRulesOf("hf-allgemeine-rhetorik-po2019")?.po.until).toBe("2028-09-30");
    expect(hf19.part?.frame).toBe("rhetorik2012");
    const procedure = examProcedureOf("hf-allgemeine-rhetorik-po2019");
    expect(procedure?.name).toBe("AT B.A. Allgemeine Rhetorik 2012");
    // Each retake by the semester after next, counted from the attempt before it (AT § 27 Abs. 2 S. 1).
    expect(procedure?.retake).toMatchObject({ maxAttempts: 3, withinSemesters: [2, 2], fromPrevious: true });
    expect(procedure?.withdrawal).toMatchObject({ writtenWorkingDays: 1, oralWorkingDays: 3 });
  });

  it("wants the Orientierungsprüfung by the end of the third semester", () => {
    expect(hf19.rules.standard?.orientation?.deadlineStudySemester).toBe(3);
    expect(summaryOf(hf19, [passed("ARHT-RHT_BA-1", 2.0)]).orientation).toMatchObject({
      kind: "orientationExam",
      ects: 9,
      met: false,
    });
    expect(summaryOf(hf19, [passed("ARHT-RHT_BA-1", 2.0), passed("ARHT-RHT_BA-2", 1.7)]).orientation).toMatchObject({
      ects: 21,
      met: true,
    });
  });

  it("weighs the Prüfungsmodul 45 %, RHT_BA-9 20 %, -8 5 %, the Rhetorikum's and the Orientierungsprüfung's modules 15 % each", () => {
    const transcript = [
      passed("ARHT-RHT_BA-10", 1.0),
      passed("ARHT-RHT_BA-9", 2.0),
      passed("ARHT-RHT_BA-8", 1.3),
      passed("ARHT-RHT_BA-7", 1.7),
      passed("ARHT-RHT_BA-2", 2.3),
      passed("ARHT-RHT_BA-1", 4.0),
    ];
    // 0,45 · 1,0 + 0,2 · 2,0 + 0,05 · 1,3 + 0,15 · 1,7 + 0,15 · 2,3 = 1,515, cut to 1,51; RHT_BA-1 counts nowhere.
    expect(overallGrade(hf19, transcript, "standard", keySkills).grade).toBe(1.51);
  });
});

describe("B.A. Allgemeine Rhetorik PO 2019, Nebenfach", () => {
  it("passes its six modules, 60 CP, and weighs RHT_BA-17 50 %, -16 10 %, -15 and -13 20 % each", () => {
    const codes = Array.from({ length: 6 }, (_, i) => `ARHT-RHT_BA-${i + 12}`);
    expect(planCheck(nf19, codes.map(planned), [], "standard").ok).toBe(true);
    const transcript = [
      passed("ARHT-RHT_BA-17", 1.3),
      passed("ARHT-RHT_BA-16", 2.0),
      passed("ARHT-RHT_BA-15", 1.7),
      passed("ARHT-RHT_BA-13", 2.7),
    ];
    // 0,5 · 1,3 + 0,1 · 2,0 + 0,2 · 1,7 + 0,2 · 2,7 = 1,73.
    expect(overallGrade(nf19, transcript, "standard").grade).toBe(1.73);
  });
});

describe("B.A. Allgemeine Rhetorik PO 2019 with Nebenfach BWL", () => {
  it("weighs the Hauptfach five and the Nebenfach three, cut to two decimals", () => {
    const degree = catalogOf({
      programme: "hf-allgemeine-rhetorik-po2019",
      parts: ["hf-allgemeine-rhetorik-po2019", "nf-bwl-po2023"],
    });
    expect(degree.id).toBe("rhetorik2012:hf-allgemeine-rhetorik-po2019+nf-bwl-po2023");
    expect(degree.rules.standard?.totalEcts).toBe(180);
    const transcript = [
      passed("ARHT-RHT_BA-10", 1.0),
      passed("ARHT-RHT_BA-9", 2.0),
      passed("ARHT-RHT_BA-8", 1.3),
      passed("ARHT-RHT_BA-7", 1.7),
      passed("ARHT-RHT_BA-2", 2.3),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    // Hauptfach 1,51 (above); Nebenfach (6 · 2,3 + 6 · 1,7) / 12 = 2,0; (5 · 1,51 + 3 · 2,0) / 8 = 1,69375 → 1,69.
    const grade = overallGrade(degree, transcript, degree.undecidedTrack);
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.51, 2]);
    expect(grade.grade).toBe(1.69);
  });
});

describe("ILIAS titles with the codes the PO 2019 prints", () => {
  it("find the ARHT- module of the student's own catalog by the bare code, alone and in a degree", () => {
    expect(catalogModuleInText(hf19, "RHT_BA-2 Einführung in die Rhetorik II (SoSe 2027)")?.code).toBe("ARHT-RHT_BA-2");
    expect(catalogModuleInText(nf19, "RHT_BA-17 Spezialisierungsmodul")?.code).toBe("ARHT-RHT_BA-17");
    const degree = catalogOf({
      programme: "hf-allgemeine-rhetorik-po2019",
      parts: ["hf-allgemeine-rhetorik-po2019", "nf-bwl-po2023"],
    });
    expect(titleModuleCode(degree, "RHT_BA-10 Prüfungsmodul")).toBe("ARHT-RHT_BA-10");
  });
});
