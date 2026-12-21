/**
 * English and American Studies as Hauptfach and Nebenfach with invented students: a complete plan passes, a typical mistake
 * fails, each Fachgesamtnote worked out by hand, the module deadline (EAS_BA_01 and 04 by the end of FS 3, BT § 12 HF, § 8 NF, with
 * KRPO § 32: no Orientierungsprüfung), and a composed B.A. with the Nebenfach BWL whose Bachelorgesamtnote
 * weighs the parts by the frame's 99 : 60. Also the Nebenfach's own EAS_BA_06 and 07, which the Hauptfach prints for other modules.
 */
import { describe, expect, it } from "vitest";
import { moduleCodeInText } from "../../moduleCode";
import { CODE_SHAPES } from "../../moduleCodeShapes";
import hfJson from "../../../data/catalogs/hf-english-and-american-studies-po2022.json";
import nfJson from "../../../data/catalogs/nf-english-and-american-studies-po2022.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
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

describe("B.A. English and American Studies, Hauptfach", () => {
  it("passes with every module and 18 CP of überfachliche Kompetenzen, and misses the ÜK courses", () => {
    const uek = [course("tcp", 6), course("career", 5), course("praktikum", 7)];
    expect(failing(hf, all(hf), uek)).toEqual([]);
    expect(failing(hf, all(hf), uek.slice(0, 2))).toEqual([["keySkills", "under"]]);
  });

  it("weighs the thesis 20 %, the Advanced and the Focus Modules 40 % each, without the Basic Modules", () => {
    const transcript = [
      passed("EAS_BA_01", 1.0),
      passed("EAS_BA_05"),
      passed("EAS_BA_06", 1.7),
      passed("EAS_BA_07", 2.3),
      passed("EAS_BA_08", 2.0),
      passed("EAS_BA_09", 1.3),
      passed("EAS_BA_10", 1.0),
      passed("EAS_BA_11", 2.7),
      passed("EAS_BA_12", 2.0),
      passed("EAS_BA_13", 1.3),
    ];
    // Advanced: (9 · 1,7 + 9 · 2,3 + 9 · 2,0 + 6 · 1,3) / 33 = 61,8 / 33 = 1,8727…; Focus: (9 · 1,0 + 9 · 2,7 + 6 · 2,0) / 24 =
    // 45,3 / 24 = 1,8875; 0,4 · 1,8727 + 0,4 · 1,8875 + 0,2 · 1,3 = 1,764…, to two decimals 1,76. EAS_BA_01 doesn't count.
    const grade = overallGrade(hf, transcript, "standard");
    expect(grade.grade).toBe(1.76);
    expect(grade.missing).toEqual([]);
  });

  it("asks for all of EAS_BA_01 and EAS_BA_04 by the end of the 3rd semester", () => {
    expect(orientation(hf, [passed("EAS_BA_01", 2.0)])).toMatchObject({
      kind: "moduleDeadline",
      ects: 9,
      required: 15,
      met: false,
    });
    expect(orientation(hf, [passed("EAS_BA_01", 2.0), passed("EAS_BA_02", 1.7)])).toMatchObject({
      ects: 9,
      met: false,
    });
    expect(orientation(hf, [passed("EAS_BA_01", 2.0), passed("EAS_BA_04", 3.0)])).toMatchObject({
      ects: 15,
      met: true,
    });
  });
});

describe("B.A. English and American Studies, Nebenfach", () => {
  it("passes with every module and misses Oral Communication marked as a Zusatzleistung", () => {
    expect(failing(nf, all(nf))).toEqual([]);
    const additional = all(nf).map((s) => (s.code === "EAS_BA_05" ? { ...s, additional: true } : s));
    expect(failing(nf, additional)).toEqual([["basic", "under"]]);
  });

  it("forms the Fachgesamtnote from the Advanced Modules alone", () => {
    const transcript = [
      passed("EAS_BA_01", 1.0),
      passed("EASNF-EAS_BA_06", 2.0),
      passed("EASNF-EAS_BA_07", 1.7),
      passed("EAS_BA_08", 2.3),
      passed("EAS_BA_09", 1.0),
    ];
    // (6 · 2,0 + 6 · 1,7 + 9 · 2,3 + 6 · 1,0) / 27 = 48,9 / 27 = 1,811…, to two decimals 1,81.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.81);
  });

  it("finds a printed EAS_BA_06 as the Nebenfach's 6-CP module, the Hauptfach's as its 9-CP one", () => {
    expect(catalogModuleInText(nf, "EAS_BA_06 Advanced Module: Literary Studies")).toMatchObject({
      code: "EASNF-EAS_BA_06",
      ects: 6,
    });
    expect(moduleCodeInText("Klausur EASNF-EAS_BA_07")).toBe("EASNF-EAS_BA_07");
    expect(moduleCodeInText("EAS_BA_06 Advanced Module: Literary Studies")).toBeNull();
    expect(catalogModuleInText(hf, "EAS_BA_06 Advanced Module: Literary Studies")).toMatchObject({
      code: "EAS_BA_06",
      ects: 9,
    });
  });

  it("has the Hauptfach's deadline for EAS_BA_01 and 04", () => {
    expect(orientation(nf, [passed("EAS_BA_04", 2.0)])).toMatchObject({
      kind: "moduleDeadline",
      ects: 6,
      required: 15,
      met: false,
    });
  });
});

describe("English and American Studies' code forms", () => {
  it("has the EAS_BA_ code form once among all forms", () => {
    // B.A. Anglistik/Amerikanistik PO 2016 (codeShapes/anglistik2016.ts) prints the same codes and adds the same form in its own
    // pull request, so each one alone holds. With both on main, the one merged second drops its copy.
    expect(
      CODE_SHAPES.filter((shape) => shape.pattern === "EAS_BA_(?:0[1-9]|1[0-3])"),
      "drop the second EAS_BA_ form",
    ).toHaveLength(1);
  });
});

describe("English and American Studies' general part", () => {
  it("is the KRPO 2021 without Wirtschaftswissenschaft's FAQ deadline for a medical certificate, in both parts", () => {
    for (const { id } of [hf, nf]) {
      expect(examProcedureOf(id)?.id, id).toBe("krpo2021-uni");
      expect(examProcedureOf(id)?.illness.certificate, id).toBeNull();
    }
  });
});

describe("B.A. with English and American Studies", () => {
  it("weighs the Hauptfach by its 99 CP without the ÜK against a Nebenfach's 60, cut to one decimal", () => {
    // One Fachgebiet key, the Lehramt subject's too: a degree never holds the Hauptfach and the Nebenfach (KRPO § 3 (1) S. 2, BT § 3).
    expect([hf.part?.subject, nf.part?.subject]).toEqual(["englisch", "englisch"]);
    const degree = catalogOf({ programme: hf.id, parts: [hf.id, "nf-bwl-po2023"] });
    expect(degree.id).toBe("krpo2021:hf-english-and-american-studies-po2022+nf-bwl-po2023");
    const transcript = [
      passed("EAS_BA_06", 1.7),
      passed("EAS_BA_07", 2.3),
      passed("EAS_BA_08", 2.0),
      passed("EAS_BA_09", 1.3),
      passed("EAS_BA_10", 1.0),
      passed("EAS_BA_11", 2.7),
      passed("EAS_BA_12", 2.0),
      passed("EAS_BA_13", 1.3),
      passed("B110", 2.0),
      passed("S100", 1.7),
    ];
    // Hauptfach 1,76 (above); Nebenfach BWL (6 · 2,0 + 6 · 1,7) / 12 = 1,85;
    // (99 · 1,76 + 60 · 1,85) / 159 = 285,24 / 159 = 1,793…, cut to 1,7.
    const grade = overallGrade(degree, transcript, degree.undecidedTrack);
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.76],
      [1, 1.85],
    ]);
    expect(grade.parts?.[0]?.weight).toBeCloseTo(99 / 159, 9);
    expect(grade.parts?.[1]?.weight).toBeCloseTo(60 / 159, 9);
    expect(grade.grade).toBe(1.7);
  });
});
