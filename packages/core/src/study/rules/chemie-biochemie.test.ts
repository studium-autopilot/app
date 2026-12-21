/**
 * The catalogs of B.Sc. Chemie (PO 2025 and PO 2014), B.Sc. Biochemie (SPO 2014), M.Sc. Advanced Biochemistry (PO 2026) and M.Sc.
 * Biochemistry (PO 2012) with invented students: a complete plan passes, a typical mistake fails, a small transcript gives the
 * Gesamtnote worked out by hand, and the Orientierungsprüfung.
 */
import { describe, expect, it } from "vitest";
import biochemieJson from "../../../data/catalogs/bsc-biochemie-po2014.json";
import chemie2014Json from "../../../data/catalogs/bsc-chemie-po2014.json";
import chemie2025Json from "../../../data/catalogs/bsc-chemie-po2025.json";
import advancedJson from "../../../data/catalogs/msc-advanced-biochemistry-po2026.json";
import biochemistryJson from "../../../data/catalogs/msc-biochemistry-po2012.json";
import { catalogModuleInText } from "../catalog/lookup";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const chemie2025 = chemie2025Json as unknown as ProgrammeCatalog;
const chemie2014 = chemie2014Json as unknown as ProgrammeCatalog;
const biochemie = biochemieJson as unknown as ProgrammeCatalog;
const advanced = advancedJson as unknown as ProgrammeCatalog;
const biochemistry = biochemistryJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const course = (id: string, block: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const summary = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01");

it("are consistent catalogs", () => {
  for (const catalog of [chemie2025, chemie2014, biochemie, advanced, biochemistry])
    expect(catalogIssues(catalog), catalog.id).toEqual([]);
});

describe("B.Sc. Chemie, PO 2025", () => {
  const compulsory = [
    "AL1",
    "AL2",
    "AC1",
    "AC2",
    "AC3",
    "AC4",
    "OC1",
    "OC2",
    "OC3",
    "OC4",
    "OC5",
    "PC1",
    "PC2",
    "PC3",
    "AN3",
    "CHE-TC",
    "PC4",
    "CHE-P",
    "CHE-M",
  ];
  const states = [...compulsory, "CHE-SK", "CHE-BA"].map(planned);

  it("passes the complete plan of 180 ECTS, every module compulsory", () => {
    const check = planCheck(chemie2025, states, [], "standard");
    expect(check.ok).toBe(true);
    expect(check.blocks.map((b) => [b.block, b.ects])).toEqual([
      ["pflicht", 156],
      ["softSkills", 12],
      ["abschluss", 12],
    ]);
  });

  it("takes every graded module by its ECTS and leaves Soft Skills out", () => {
    const transcript = [passed("AL1", 2.0), passed("AL2", 1.0), passed("CHE-SK"), passed("CHE-BA", 1.7)];
    // (6 · 2,0 + 9 · 1,0 + 12 · 1,7) / 27 = 41,4 / 27 = 1,5333…, cut to 1,53.
    expect(overallGrade(chemie2025, transcript, "standard", []).grade).toBe(1.53);
  });

  it("needs Grundkonzepte der Allgemeinen Chemie for the Orientierungsprüfung", () => {
    expect(summary(chemie2025, [passed("AL2", 2.0)]).orientation).toMatchObject({ ects: 0, required: 6, met: false });
    expect(summary(chemie2025, [passed("AL1", 3.3)]).orientation).toMatchObject({ ects: 6, met: true });
  });
});

describe("B.Sc. Chemie, PO 2014", () => {
  const modules = [
    "CHE-AL",
    "CHE-AC1",
    "CHE-AC2",
    "CHE-OC1",
    "CHE-OC2",
    "CHE-PC1",
    "CHE-PC2",
    "CHE-P",
    "CHE-M",
    "CHE14-SK",
    "CHE-BA",
  ];

  it("passes its eleven modules, shares P, M and the thesis with PO 2025, and sets no last semester", () => {
    expect(planCheck(chemie2014, modules.map(planned), [], "standard").ok).toBe(true);
    const facts = (catalog: ProgrammeCatalog, code: string) => catalog.modules.find((m) => m.code === code);
    for (const code of ["CHE-P", "CHE-M", "CHE-BA"])
      expect(facts(chemie2014, code)?.ects, code).toBe(facts(chemie2025, code)?.ects);
    expect(summary(chemie2014, []).finalDeadline).toBeNull();
  });

  it("counts Soft Skills with 2 of its 9 ECTS", () => {
    const transcript = [passed("CHE-AL", 2.0), passed("CHE-BA", 1.0), passed("CHE14-SK", 1.0)];
    // Rest (15 · 2,0 + 12 · 1,0) / 27 = 14 / 9; Gesamtnote (171 · 14/9 + 2 · 1,0) / 173 = 268 / 173 = 1,549…, cut to 1,54.
    expect(overallGrade(chemie2014, transcript, "standard", []).grade).toBe(1.54);
  });
});

describe("B.Sc. Biochemie, SPO 2014", () => {
  const core = [
    "BC-1",
    "BC-2",
    "BC-3",
    "BC-6",
    "BC-7",
    "BC-8a",
    "BC-8b",
    "BC-9a",
    "BC-9b",
    "BC-10a",
    "BC-10b",
    "BC-12",
  ];
  const states = [...core, "BC-4", "BC-5", "BC-11", "BC-13", "BC-14", "BC-17", "BC-18"].map(planned);
  const electives = [
    course("w1", "wahlpflichtBiochemie", 12),
    course("w2", "wahlpflichtBiochemie", 6),
    course("n", "wahlpflichtNaturwissenschaften", 6),
  ];
  const softSkills = course("s", "softSkills", 21);

  it("passes a complete plan with 18 + 6 ECTS of Wahlpflicht", () => {
    const check = planCheck(biochemie, states, [...electives, softSkills], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with more than 12 ECTS of other natural sciences", () => {
    const tooMuch = [
      course("w", "wahlpflichtBiochemie", 9),
      course("n", "wahlpflichtNaturwissenschaften", 15),
      softSkills,
    ];
    expect(failing(planCheck(biochemie, states, tooMuch, "standard"))).toEqual([
      "wahlpflichtBiochemie",
      "wahlpflichtNaturwissenschaften",
    ]);
  });

  it("leaves the further compulsory modules out of the grade", () => {
    const transcript = [passed("BC-1", 2.0), passed("BC-4", 1.0), passed("BC-18", 1.0)];
    // (12 · 2,0 + 12 · 1,0 + 6 · 3,0) / 30 = 54 / 30 = 1,8; BC-4 doesn't count.
    expect(overallGrade(biochemie, transcript, "standard", [course("w", "wahlpflichtBiochemie", 6, 3.0)]).grade).toBe(
      1.8,
    );
  });

  it("needs BC-1 and BC-2 for the Orientierungsprüfung and sets no last semester", () => {
    expect(summary(biochemie, [passed("BC-1", 2.0)]).orientation).toMatchObject({ ects: 12, required: 15, met: false });
    expect(summary(biochemie, [passed("BC-1", 2.0), passed("BC-2", 1.7)]).orientation).toMatchObject({ met: true });
    expect(summary(biochemie, []).finalDeadline).toBeNull();
  });
});

describe("Chemie's printed codes in course titles", () => {
  it("find the prefixed module by the code the handbook prints", () => {
    expect(catalogModuleInText(chemie2025, "Klausur TC")?.code).toBe("CHE-TC");
    expect(catalogModuleInText(chemie2025, "Übung AC1")?.code).toBe("AC1");
    expect(catalogModuleInText(chemie2014, "Klausur AC1")?.code).toBe("CHE-AC1");
    expect(catalogModuleInText(chemie2014, "Praktikum AL")?.code).toBe("CHE-AL");
  });

  it("leave a printed code that is a single letter or a degree's abbreviation to its full code: titles use those for other things", () => {
    expect(catalogModuleInText(chemie2025, "(P) Grundpraktikum Allgemeine Chemie AL2")?.code).toBe("AL2");
    expect(catalogModuleInText(chemie2025, "Prof. M. Maier: Anorganische Chemie AC1")?.code).toBe("AC1");
    expect(catalogModuleInText(chemie2025, "M.Sc. Infoveranstaltung Chemie")).toBeNull();
    expect(catalogModuleInText(chemie2014, "Physik P")).toBeNull();
    expect(catalogModuleInText(chemie2025, "Infotreffen BA und MA")).toBeNull();
    expect(catalogModuleInText(chemie2014, "Physik CHE-P")?.code).toBe("CHE-P");
    expect(catalogModuleInText(chemie2025, "Bachelorarbeit CHE-BA")?.code).toBe("CHE-BA");
  });

  it("find the student's code behind a room number, which has a WiWi code's form", () => {
    expect(catalogModuleInText(chemie2025, "OC1 Organische Chemie (Raum C102)")?.code).toBe("OC1");
    expect(catalogModuleInText(chemie2025, "Hörsaal H101: Übung AC1")?.code).toBe("AC1");
    expect(catalogModuleInText(chemie2014, "Seminar C205, Klausur AC1")?.code).toBe("CHE-AC1");
  });

  it("leave PO 2014's Soft Skills to its full code, since PO 2025's CHE-SK is another module", () => {
    expect(catalogModuleInText(chemie2014, "Soft Skills SK")).toBeNull();
    expect(catalogModuleInText(chemie2014, "Soft Skills CHE14-SK")?.code).toBe("CHE14-SK");
    expect(catalogModuleInText(chemie2025, "Soft Skills SK")?.code).toBe("CHE-SK");
  });
});

describe("M.Sc. Advanced Biochemistry, PO 2026", () => {
  const codes = ["ABC", "CT", "EC-BCH", "EC2", "EC3", "LABTUE", "LAB2", "LAB3", "AQ", "MSC"].map((c) => `BCH-M-${c}`);

  it("passes the ten modules of 120 ECTS and sets the last exam semester at 8", () => {
    expect(planCheck(advanced, codes.map(planned), [], "standard").ok).toBe(true);
    expect(advanced.rules.standard?.maxStudySemesters).toBe(8);
    expect(summary(advanced, []).finalDeadline).not.toBeNull();
  });

  it("weights thesis 34 %, Advanced Biochemistry 34 % and the courses' mean 32 %", () => {
    const transcript = [
      passed("BCH-M-ABC", 2.0),
      passed("BCH-M-EC-BCH", 1.3),
      passed("BCH-M-EC2", 1.7),
      passed("BCH-M-LABTUE"),
      passed("BCH-M-MSC", 1.0),
    ];
    // Courses (1,3 + 1,7) / 2 = 1,5; Gesamtnote 0,34 · 1,0 + 0,34 · 2,0 + 0,32 · 1,5 = 1,5.
    expect(overallGrade(advanced, transcript, "standard", []).grade).toBe(1.5);
  });
});

describe("M.Sc. Biochemistry, PO 2012", () => {
  const codes = ["BCM12-1", "BCM12-2", "BCM12-3", "BCM12-5", "BCM12-6a", "BCM12-6b", "BCM12-6c", "BCM12-7"];

  it("passes with 12 ECTS of own electives and fails without them", () => {
    expect(
      planCheck(
        biochemistry,
        codes.map(planned),
        [course("e1", "electives", 6), course("e2", "electives", 6)],
        "standard",
      ).ok,
    ).toBe(true);
    expect(failing(planCheck(biochemistry, codes.map(planned), [], "standard"))).toEqual(["electives"]);
  });

  it("weights module 7 and module 1 34 % each and modules 3 and 4 32 %", () => {
    const transcript = [passed("BCM12-1", 2.0), passed("BCM12-3", 1.0), passed("BCM12-7", 1.3)];
    // Modules 3 and 4: (6 · 1,0 + 6 · 2,0) / 12 = 1,5; Gesamtnote 0,34 · 1,3 + 0,34 · 2,0 + 0,32 · 1,5 = 1,602, cut to 1,60.
    expect(overallGrade(biochemistry, transcript, "standard", [course("e", "electives", 6, 2.0)]).grade).toBe(1.6);
  });
});

describe("M.Sc. Biochemistry and Advanced Biochemistry, one programme under two names", () => {
  it("joins PO 2012 to Advanced Biochemistry, whose start decides the PO as for any programme", () => {
    const family = familyOf("msc-biochemistry-po2012");
    expect(family?.family).toBe("msc-advanced-biochemistry");
    expect(family?.name).toBe("M.Sc. Advanced Biochemistry");
    expect(family?.pos.map((po) => po.id)).toEqual(["msc-advanced-biochemistry-po2026", "msc-biochemistry-po2012"]);
    if (!family) return;
    expect(defaultPo(family, "WS 2025/26", "2026-12-12")).toBe("msc-biochemistry-po2012");
    expect(poChoices(family, "WS 2025/26", "2026-12-12")).toHaveLength(2);
    expect(defaultPo(family, "WS 2026/27", "2026-12-12")).toBe("msc-advanced-biochemistry-po2026");
    // After 31.03.2030 its students study under PO 2026.
    expect(poChoices(family, "WS 2025/26", "2030-04-01").map((po) => po.id)).toEqual([
      "msc-advanced-biochemistry-po2026",
    ]);
  });
});
