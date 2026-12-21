/**
 * B.A. Anglistik/Amerikanistik (PO 2016) as Hauptfach and Nebenfach under the Fachbereich Neuphilologie's general part of 2017, with
 * invented students: a complete plan passes, a typical mistake fails, the Orientierungsprüfung, each part's Fachnote, the codes the
 * PO 2022 prints for other modules, and two composed degrees whose Gesamtnote weighs the Hauptfach 5 : 3, worked out by hand.
 */
import { describe, expect, it } from "vitest";
import { moduleCodeInText } from "../../moduleCode";
import { CODE_SHAPES } from "../../moduleCodeShapes";
import hfJson from "../../../data/catalogs/hf-anglistik-amerikanistik-po2016.json";
import nfJson from "../../../data/catalogs/nf-anglistik-amerikanistik-po2016.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText, titleModuleCode } from "../catalog/lookup";
import { familyOf } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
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
const all = (catalog: ProgrammeCatalog) => catalog.modules.map((m) => planned(m.code));
const failing = (catalog: ProgrammeCatalog, states: readonly ModuleState[], courses: readonly OwnCourse[] = []) =>
  planCheck(catalog, states, courses, "standard")
    .blocks.filter((b) => b.state !== "ok")
    .map((b) => [b.block, b.state]);
const course = (id: string, ects: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block: "keySkills",
});
const orientation = (catalog: ProgrammeCatalog, modules: readonly ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01")
    .orientation;

/** The Hauptfach's graded modules past the Basic Modules. */
const hfTranscript = [
  passed("EAS_BA_01", 1.0),
  passed("EAS_BA_05"),
  passed("EAS_BA_06", 1.7),
  passed("EAS_BA_07", 2.3),
  passed("EAS_BA_08", 2.0),
  passed("AAK-EAS_BA_09", 1.3),
  passed("EAS_BA_10", 1.0),
  passed("EAS_BA_11", 2.7),
  passed("AAK-EAS_BA_12", 2.0),
  passed("EAS_BA_13", 1.3),
];

describe("B.A. Anglistik/Amerikanistik, Hauptfach (PO 2016)", () => {
  it("passes with every module and 18 CP of überfachliche Kompetenzen, 120 CP, and misses the ÜK courses", () => {
    const uek = [course("career", 9), course("praktikum", 9)];
    expect(failing(hf, all(hf), uek)).toEqual([]);
    expect(planCheck(hf, all(hf), uek, "standard").blocks.reduce((total, b) => total + b.ects, 0)).toBe(120);
    expect(failing(hf, all(hf), uek.slice(0, 1))).toEqual([["keySkills", "under"]]);
  });

  it("weighs the thesis 20 %, the Zwischenprüfung and the Focus Modules 40 % each, without the Basic Modules", () => {
    // Zwischenprüfung (9 · 1,7 + 9 · 2,3 + 9 · 2,0 + 6 · 1,3) / 33 = 61,8 / 33 = 1,8727…; Focus (9 · 1,0 + 9 · 2,7 + 6 · 2,0) / 24
    // = 1,8875; 0,4 · 1,8727 + 0,4 · 1,8875 + 0,2 · 1,3 = 1,764…, cut to 1,76. EAS_BA_01 doesn't count.
    const grade = overallGrade(hf, hfTranscript, "standard");
    expect(grade.grade).toBe(1.76);
    expect(grade.missing).toEqual([]);
  });

  it("has a real Orientierungsprüfung: all of EAS_BA_01 and Language and Use by the end of the 3rd semester", () => {
    expect(orientation(hf, [passed("EAS_BA_01", 2.0)])).toMatchObject({
      kind: "orientationExam",
      ects: 9,
      required: 15,
      met: false,
    });
    expect(orientation(hf, [passed("EAS_BA_01", 2.0), passed("EAS_BA_02", 1.7)])).toMatchObject({
      ects: 9,
      met: false,
    });
    expect(orientation(hf, [passed("EAS_BA_01", 2.0), passed("AAK-EAS_BA_04", 3.0)])).toMatchObject({
      ects: 15,
      met: true,
    });
  });

  it("finds a printed EAS_BA_04 as Language and Use, a printed EAS_BA_06 as the shared Advanced Module", () => {
    expect(catalogModuleInText(hf, "EAS_BA_04 Language and Use")).toMatchObject({
      code: "AAK-EAS_BA_04",
      title: "Language and Use",
    });
    expect(catalogModuleInText(hf, "EAS_BA_12 Focus Module: Translation II")?.code).toBe("AAK-EAS_BA_12");
    expect(catalogModuleInText(hf, "EAS_BA_06 Advanced Module: Literary Studies")).toMatchObject({
      code: "EAS_BA_06",
      ects: 9,
    });
  });

  it("continues as English and American Studies: one family across both names", () => {
    expect(familyOf(hf.id)?.family).toBe("hf-english-and-american-studies");
    expect(familyOf(nf.id)?.family).toBe("nf-english-and-american-studies");
  });
});

describe("B.A. Anglistik/Amerikanistik, Nebenfach (PO 2016)", () => {
  it("passes with every module, 60 CP, and misses Oral Communication marked as a Zusatzleistung", () => {
    expect(failing(nf, all(nf))).toEqual([]);
    const additional = all(nf).map((s) => (s.code === "EAS_BA_05" ? { ...s, additional: true } : s));
    expect(failing(nf, additional)).toEqual([["basic", "under"]]);
  });

  it("forms the Fachnote from the Advanced Modules alone, and has the Hauptfach's Orientierungsprüfung", () => {
    const transcript = [
      passed("EAS_BA_01", 1.0),
      passed("AAK-EAS_BA_06", 2.0),
      passed("AAK-EAS_BA_07", 1.7),
      passed("EAS_BA_08", 2.3),
      passed("AAK-EAS_BA_09", 1.0),
    ];
    // (6 · 2,0 + 6 · 1,7 + 9 · 2,3 + 6 · 1,0) / 27 = 48,9 / 27 = 1,811…, cut to 1,81.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.81);
    expect(orientation(nf, [passed("AAK-EAS_BA_04", 2.0)])).toMatchObject({
      kind: "orientationExam",
      ects: 6,
      required: 15,
      met: false,
    });
  });

  it("finds a printed EAS_BA_06 as the Nebenfach's 6-CP seminar", () => {
    expect(catalogModuleInText(nf, "EAS_BA_06 Advanced Module: Literary Studies")).toMatchObject({
      code: "AAK-EAS_BA_06",
      ects: 6,
    });
  });
});

describe("B.A. degrees with Anglistik/Amerikanistik (AT Neuphilologie 2017)", () => {
  it("weighs the Hauptfach 5 : 3 against a KRPO Nebenfach, cut to two decimals", () => {
    expect([hf.part?.subject, nf.part?.subject]).toEqual(["englisch", "englisch"]);
    const degree = catalogOf({ programme: hf.id, parts: [hf.id, "nf-bwl-po2023"] });
    expect(degree.id).toBe("neuphil2017:hf-anglistik-amerikanistik-po2016+nf-bwl-po2023");
    expect(degree.rules.standard?.totalEcts).toBe(180);
    // Hauptfach 1,76 (above); Nebenfach BWL (6 · 2,0 + 6 · 1,7) / 12 = 1,85; (5 · 1,76 + 3 · 1,85) / 8 = 14,35 / 8 = 1,79375,
    // cut to 1,79.
    const grade = overallGrade(
      degree,
      [...hfTranscript, passed("B110", 2.0), passed("S100", 1.7)],
      degree.undecidedTrack,
    );
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.76],
      [1, 1.85],
    ]);
    expect(grade.parts?.[0]?.weight).toBeCloseTo(5 / 8, 9);
    expect(grade.parts?.[1]?.weight).toBeCloseTo(3 / 8, 9);
    expect(grade.grade).toBe(1.79);
  });

  it("takes the Nebenfach under Allgemeine Sprachwissenschaft and weighs it 3 of 8", () => {
    const degree = catalogOf({
      programme: "hf-allgemeine-sprachwissenschaft-po2013",
      parts: ["hf-allgemeine-sprachwissenschaft-po2013", nf.id],
    });
    expect(degree.id).toBe("neuphil2017:hf-allgemeine-sprachwissenschaft-po2013+nf-anglistik-amerikanistik-po2016");
    const transcript = [
      ...["ASW-BA-04", "ASW-BA-05", "ASW-BA-06", "ASW-BA-07"].map((code) => passed(code, 2.0)),
      ...["ASW-BA-08", "ASW-BA-09", "ASW-BA-10"].map((code) => passed(code, 1.7)),
      passed("ASW-BA-11", 1.0),
      passed("AAK-EAS_BA_06", 2.0),
      passed("AAK-EAS_BA_07", 1.7),
      passed("EAS_BA_08", 2.3),
      passed("AAK-EAS_BA_09", 1.0),
    ];
    // Allgemeine Sprachwissenschaft 0,4 · 2,0 + 0,4 · 1,7 + 0,2 · 1,0 = 1,68; Anglistik/Amerikanistik 1,81 (above);
    // (5 · 1,68 + 3 · 1,81) / 8 = 13,83 / 8 = 1,72875, cut to 1,72.
    const grade = overallGrade(degree, transcript, degree.undecidedTrack);
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.68],
      [1, 1.81],
    ]);
    expect(grade.grade).toBe(1.72);
  });
});

describe("Anglistik/Amerikanistik 2016's code forms", () => {
  it("has the EAS_BA_ code form once among all forms", () => {
    // B.A. English and American Studies PO 2022 (codeShapes/eas.ts) prints the same codes and adds the same form in its own pull
    // request, so each one alone holds. With both on main, the one merged second drops its copy.
    expect(
      CODE_SHAPES.filter((shape) => shape.pattern === "EAS_BA_(?:0[1-9]|1[0-3])"),
      "drop the second EAS_BA_ form",
    ).toHaveLength(1);
  });
});

describe("ILIAS titles in a degree with Anglistik/Amerikanistik 2016", () => {
  it("find the prefixed module by the bare EAS_BA code the handbook prints", () => {
    const degree = catalogOf({ programme: hf.id, parts: [hf.id, "nf-bwl-po2023"] });
    expect(titleModuleCode(degree, "EAS_BA_04 Language and Use (WS 2026/27)")).toBe("AAK-EAS_BA_04");
    expect(titleModuleCode(degree, "EAS_BA_09 Focus Module")).toBe("AAK-EAS_BA_09");
    expect(titleModuleCode(degree, "EAS_BA_06 Advanced Module: Literary Studies")).toBe("EAS_BA_06");
  });

  it("count the prefixed code in any title, the printed one only within the student's catalog", () => {
    expect(moduleCodeInText("Klausur AAK-EAS_BA_12")).toBe("AAK-EAS_BA_12");
    expect(moduleCodeInText("EAS_BA_04 Language and Use")).toBeNull();
  });
});
