/**
 * B.A. Internationale Literaturen as Hauptfach and Nebenfach with invented students: a complete plan passes, a typical mistake
 * fails, each part's Fachnote and a composed degree's Gesamtnote worked out by hand.
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-internationale-literaturen-po2022.json";
import nfJson from "../../../data/catalogs/nf-internationale-literaturen-po2022.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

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
  { id: "1", title: "Literaturvermittlung im Verlag", ects: 12, passed: true, block: "keySkills" },
  { id: "2", title: "Französisch B1", ects: 9, passed: true, block: "keySkills" },
];

describe("B.A. Internationale Literaturen, Hauptfach", () => {
  const compulsory = [
    "IL_BA_01",
    "IL_BA_02",
    "IL_BA_03",
    "IL_BA_05",
    "IL_BA_06",
    "IL_BA_07",
    "IL_BA_08",
    "IL_BA_09",
    "IL_BA_10",
  ];

  it("passes a complete plan of 120 CP: the Importmodul or the semester abroad, and the überfachliche Kompetenzen", () => {
    const check = planCheck(hf, [...compulsory, "IL_BA_04_b"].map(planned), keySkills, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.reduce((total, b) => total + b.ects, 0)).toBe(120);
  });

  it("fails with both forms of the Wahlpflichtmodul and no überfachliche Kompetenzen", () => {
    const check = planCheck(hf, [...compulsory, "IL_BA_04_a", "IL_BA_04_b"].map(planned), [], "standard");
    expect(failing(check)).toEqual(["elective", "keySkills"]);
  });

  it("has no Frist for its first modules: KRPO has no Orientierungsprüfung and the BT sets none", () => {
    const summary = ectsSummary(
      { catalog: hf, calendar, profile: profile({ track: "standard" }), modules: [], courses: [] },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
  });

  it("weights the Bachelorarbeit 20 % and every other graded module 80 %, cut to two decimals", () => {
    const transcript = [
      passed("IL_BA_10", 1.3),
      passed("IL_BA_01", 2.0),
      passed("IL_BA_04_a", 1.7),
      passed("IL_BA_05"),
    ];
    // Rest: (12 · 2,0 + 15 · 1,7) / 27 = 49,5 / 27 = 1,8333…; Fachnote 0,2 · 1,3 + 0,8 · 1,8333… = 1,7266…, cut to 1,72.
    expect(overallGrade(hf, transcript, "standard", keySkills).grade).toBe(1.72);
  });

  it("follows the KRPO's exam rules", () => {
    expect(examProcedureOf("hf-internationale-literaturen-po2022")?.name).toBe("KRPO 2021");
    expect(studyRulesOf("hf-internationale-literaturen-po2022")?.thesis?.admission?.ects).toBeNull();
  });
});

describe("B.A. Internationale Literaturen, Nebenfach", () => {
  it("passes its six modules, 60 CP", () => {
    const check = planCheck(
      nf,
      ["IL_BA_01", "IL_BA_02", "IL_BA_03", "IL_BA_07", "IL_BA_08", "IL_BA_09"].map(planned),
      [],
      "standard",
    );
    expect(check.ok).toBe(true);
    expect(check.blocks.reduce((total, b) => total + b.ects, 0)).toBe(60);
  });

  it("averages every graded module by CP, and refuses a grade no exam gives", () => {
    const transcript = [passed("IL_BA_01", 2.0), passed("IL_BA_08", 1.3), passed("IL_BA_09", 3.0)];
    // (12 · 2,0 + 12 · 1,3 + 9 · 3,0) / 33 = 66,6 / 33 = 2,0181…, cut to 2,01.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(2.01);
    expect(overallGrade(nf, [...transcript, passed("IL_BA_02", 0.7)], "standard").invalid).toEqual(["IL_BA_02"]);
  });
});

describe("B.A. Internationale Literaturen with Nebenfach BWL", () => {
  const degree = catalogOf({
    programme: "hf-internationale-literaturen-po2022",
    parts: ["hf-internationale-literaturen-po2022", "nf-bwl-po2023"],
  });

  it("adds up to 180 CP and weighs the Hauptfach 99 against the Nebenfach's 60, cut to one decimal", () => {
    expect(degree.id).toBe("krpo2021:hf-internationale-literaturen-po2022+nf-bwl-po2023");
    expect(degree.rules.standard?.totalEcts).toBe(180);
    const transcript = [
      passed("IL_BA_10", 1.0),
      passed("IL_BA_01", 2.0),
      passed("IL_BA_02", 1.7),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    // Hauptfach: rest (12 · 2,0 + 9 · 1,7) / 21 = 1,8714…, 0,2 · 1,0 + 0,8 · 1,8714… = 1,6971… → 1,69; Nebenfach (6 · 2,3 + 6 · 1,7) / 12
    // = 2,0; (99 · 1,69 + 60 · 2,0) / 159 = 1,8069… → 1,8.
    const grade = overallGrade(degree, transcript, degree.undecidedTrack);
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.69, 2]);
    expect(grade.grade).toBe(1.8);
  });
});
