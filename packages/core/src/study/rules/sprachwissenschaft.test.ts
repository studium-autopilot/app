/**
 * B.A. Allgemeine Sprachwissenschaft as Hauptfach and Nebenfach, and the Nebenfach Computerlinguistik, under the Fachbereich
 * Neuphilologie's general part of 2017, with invented students: a complete plan passes, a typical mistake fails, the
 * Orientierungsprüfung, each part's Fachnote, a degree with a KRPO 2021 Nebenfach whose Gesamtnote weighs the Hauptfach 5 : 3,
 * worked out by hand, and the modules Computerlinguistik shares with that Hauptfach.
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-allgemeine-sprachwissenschaft-po2013.json";
import nfJson from "../../../data/catalogs/nf-allgemeine-sprachwissenschaft-po2013.json";
import { catalogOf } from "../catalog/degree";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf } from "../regulations/registry";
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
  { id: "1", title: "Statistik mit R", ects: 9, passed: true, block: "keySkills" },
  { id: "2", title: "Praktikum Sprachtechnologie", ects: 12, passed: true, block: "keySkills" },
];
const hfModules = Array.from({ length: 11 }, (_, i) => `ASW-BA-${String(i + 1).padStart(2, "0")}`);

describe("B.A. Allgemeine Sprachwissenschaft, Hauptfach", () => {
  it("passes its eleven modules and the überfachliche Kompetenzen, 120 CP, and fails without the latter", () => {
    const check = planCheck(hf, hfModules.map(planned), keySkills, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.reduce((total, b) => total + b.ects, 0)).toBe(120);
    expect(failing(planCheck(hf, hfModules.map(planned), [], "standard"))).toEqual(["keySkills"]);
  });

  it("has the Orientierungsprüfung in ASW-BA-01 to -03", () => {
    const summary = (modules: ModuleState[]) =>
      ectsSummary(
        { catalog: hf, calendar, profile: profile({ track: "standard" }), modules, courses: [] },
        "2027-03-01",
      ).orientation;
    expect(summary([passed("ASW-BA-01", 1.7), passed("ASW-BA-02", 2.0)])).toMatchObject({ ects: 12, met: false });
    expect(summary([passed("ASW-BA-01", 1.7), passed("ASW-BA-02", 2.0), passed("ASW-BA-03", 2.3)])).toMatchObject({
      ects: 18,
      met: true,
    });
  });

  it("weighs the Zwischenprüfung's modules 40 %, the Vertiefungsmodule 40 % and the Bachelorarbeit 20 %, without ASW-BA-01 to -03", () => {
    const transcript = [
      passed("ASW-BA-04", 2.0),
      passed("ASW-BA-05", 1.7),
      passed("ASW-BA-08", 2.3),
      passed("ASW-BA-11", 1.3),
      passed("ASW-BA-01", 4.0),
    ];
    // 0,4 · (9 · 2,0 + 9 · 1,7) / 18 + 0,4 · 2,3 + 0,2 · 1,3 = 0,74 + 0,92 + 0,26 = 1,92.
    expect(overallGrade(hf, transcript, "standard", keySkills).grade).toBe(1.92);
  });

  it("follows the Fachbereich's B.A. general part of 2017: two retakes, one working day before a written exam, three before an oral one", () => {
    const procedure = examProcedureOf("hf-allgemeine-sprachwissenschaft-po2013");
    expect(procedure?.name).toBe("AT B.A. Neuphilologie 2017");
    expect(procedure?.withdrawal).toMatchObject({ writtenWorkingDays: 1, oralWorkingDays: 3 });
    expect(procedure?.retake).toMatchObject({ maxAttempts: 3, withinSemesters: [2, 2] });
  });
});

describe("B.A. Allgemeine Sprachwissenschaft, Nebenfach", () => {
  it("passes its eight modules, 60 CP, and averages every graded module by ECTS", () => {
    const codes = [
      "ASW-BA-01",
      "ASW-BA-02",
      "ASW-BA-03",
      "ASW-BA-04",
      "ASW-BA-05",
      "ASW-BA-06",
      "ASW-BA-07",
      "ASW-BA-12",
    ];
    expect(planCheck(nf, codes.map(planned), [], "standard").ok).toBe(true);
    const transcript = [passed("ASW-BA-01", 1.3), passed("ASW-BA-04", 2.0), passed("ASW-BA-12", 2.3)];
    // (6 · 1,3 + 9 · 2,0 + 6 · 2,3) / 21 = 39,6 / 21 = 1,8857…, cut to 1,88.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.88);
  });
});

describe("B.A. Allgemeine Sprachwissenschaft with Nebenfach BWL (KRPO 2021)", () => {
  const degree = catalogOf({
    programme: "hf-allgemeine-sprachwissenschaft-po2013",
    parts: ["hf-allgemeine-sprachwissenschaft-po2013", "nf-bwl-po2023"],
  });

  it("takes a KRPO Nebenfach and weighs the Fachnoten 5 : 3, cut to two decimals", () => {
    expect(degree.id).toBe("neuphil2017:hf-allgemeine-sprachwissenschaft-po2013+nf-bwl-po2023");
    expect(degree.rules.standard?.totalEcts).toBe(180);
    const transcript = [
      passed("ASW-BA-04", 2.0),
      passed("ASW-BA-05", 1.7),
      passed("ASW-BA-08", 2.3),
      passed("ASW-BA-11", 1.3),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    // Hauptfach 1,92 (above); Nebenfach (6 · 2,3 + 6 · 1,7) / 12 = 2,0; (5 · 1,92 + 3 · 2,0) / 8 = 1,95.
    const grade = overallGrade(degree, transcript, degree.undecidedTrack);
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.92, 2]);
    expect(grade.grade).toBe(1.95);
  });
});

describe("Nebenfach Computerlinguistik", () => {
  const id = "nf-computerlinguistik-po2013";
  const own = ["ISCL-BA-01", "ISCL-BA-04", "ISCL-BA-05", "ISCL-BANF-01", "ISCL-BANF-02"];
  const minor = bundledCatalog(id);
  const beside = (major: string) => catalogOf({ programme: major, parts: [major, id] });

  it("passes its seven modules, 60 CP, fails with one as a Zusatzleistung, and averages every module by ECTS", () => {
    const shared = ["ASW-BA-01", "ASW-BA-02"];
    expect(planCheck(minor, [...own, ...shared].map(planned), [], "standard").ok).toBe(true);
    const additional = [...own, ...shared].map((code) => ({ ...planned(code), additional: code === "ASW-BA-02" }));
    expect(failing(planCheck(minor, additional, [], "standard"))).toEqual(["linguistics"]);
    const grades = [1.7, 2.0, 1.0, 1.3, 2.3, 3.0, 2.0];
    const transcript = [...own, ...shared].map((code, i) => passed(code, grades[i]));
    // (12 · 1,7 + 12 · 2,0 + 6 · 1,0 + 9 · 1,3 + 9 · 2,3 + 6 · 3,0 + 6 · 2,0) / 60 = 112,8 / 60 = 1,88.
    expect(overallGrade(minor, transcript, "standard").grade).toBe(1.88);
  });

  it("asks for one of ISCL-BA-01 and ISCL-BA-04 by the end of the 3rd semester (BT § 6)", () => {
    const orientation = (codes: string[]) =>
      ectsSummary(
        {
          catalog: minor,
          calendar,
          profile: profile({ track: "standard" }),
          modules: codes.map((code) => passed(code, 2.0)),
          courses: [],
        },
        "2027-03-01",
      ).orientation;
    expect(orientation(["ISCL-BA-04"])).toMatchObject({ ects: 12, met: true });
    expect(orientation(["ISCL-BA-05", "ASW-BA-01"])).toMatchObject({ met: false });
  });

  it("names no last day to withdraw: whether the B.A. Computerlinguistik's ten days hold is open (AT § 33 Abs. 5)", () => {
    const procedure = examProcedureOf(id);
    expect(procedure?.withdrawal.unconfirmed).toBe(true);
    expect(procedure && withdrawalDeadline(procedure, "2027-02-08", "written")).toBeNull();
  });

  it("counts the two linguistics modules once beside Hauptfach Allgemeine Sprachwissenschaft and leaves their 12 CP open", () => {
    const degree = beside("hf-allgemeine-sprachwissenschaft-po2013");
    expect(degree.modules.filter((m) => m.code === "ASW-BA-01")).toHaveLength(1);
    const rules = Object.values(degree.rules)[0];
    expect(rules?.totalEcts).toBe(180);
    const open = rules?.modelPlan.filter((e) => e.kind === "block" && e.blocks.includes(`${id}:linguistics`));
    expect(open?.map((e) => [e.studySemester, e.ects])).toEqual([
      [3, 6],
      [3, 6],
    ]);
    const check = planCheck(degree, [...hfModules, ...own].map(planned), keySkills, degree.undecidedTrack);
    expect(failing(check)).toEqual([`${id}:linguistics`]);
  });

  it("holds them itself beside another Hauptfach", () => {
    const degree = beside("hf-germanistik-po2022");
    const rules = Object.values(degree.rules)[0];
    const planned3 = rules?.modelPlan.flatMap((e) => (e.kind === "module" && e.studySemester === 3 ? [e.code] : []));
    expect(rules?.totalEcts).toBe(180);
    expect(planned3).toEqual(expect.arrayContaining(["ASW-BA-01", "ASW-BA-02"]));
  });
});
