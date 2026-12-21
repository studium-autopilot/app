/**
 * B.A. Germanistik (Hauptfach, Nebenfach) and Deutsch in the B.Ed. and M.Ed. with invented students: a complete plan passes, a
 * typical mistake fails, the Fristmodule (a BT module deadline, no Orientierungsprüfung), each part's Fachnote and two composed
 * degrees' Gesamtnoten worked out by hand.
 */
import { describe, expect, it } from "vitest";
import bedJson from "../../../data/catalogs/bed-deutsch-po2022.json";
import hfJson from "../../../data/catalogs/hf-germanistik-po2022.json";
import medJson from "../../../data/catalogs/med-deutsch-po2022.json";
import nfJson from "../../../data/catalogs/nf-germanistik-po2022.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { atMed } from "../regulations/lehramtSources";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { gradeGroups, overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;
const bed = bedJson as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;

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
  { id: "1", title: "Rhetorik für Studierende", ects: 9, passed: true, block: "keySkills" },
  { id: "2", title: "Praktikum Verlag", ects: 12, passed: true, block: "keySkills" },
];
const orientationOf = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01")
    .orientation;

describe("B.A. Germanistik, Hauptfach", () => {
  const compulsory = [
    "GER-BA-01",
    "GER-BA-02",
    "GER-BA-03",
    "GER-BA-04",
    "GER-BA-05",
    "GER-BA-06",
    "GER-BA-07",
    "GER-BA-08",
    "GER-BA-12",
  ];

  it("passes a complete plan of 120 CP: one Spezialisierungsmodul and the überfachliche Kompetenzen", () => {
    const check = planCheck(hf, [...compulsory, "GER-BA-10"].map(planned), keySkills, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.reduce((total, b) => total + b.ects, 0)).toBe(120);
  });

  it("fails with two Spezialisierungsmodule and no überfachliche Kompetenzen", () => {
    const check = planCheck(hf, [...compulsory, "GER-BA-09", "GER-BA-11"].map(planned), [], "standard");
    expect(failing(check)).toEqual(["specialisation", "keySkills"]);
  });

  it("keeps the BT's Frist as a module deadline, no Orientierungsprüfung: two of the three Grundlagenmodule", () => {
    expect(orientationOf(hf, [passed("GER-BA-01", 2.0)])).toMatchObject({
      kind: "moduleDeadline",
      ects: 6,
      met: false,
    });
    expect(orientationOf(hf, [passed("GER-BA-01", 2.0), passed("GER-BA-03", 3.0)])).toMatchObject({
      ects: 12,
      met: true,
    });
  });

  it("weights the Bachelorarbeit 20 % and the other graded modules 80 %, without the Grundlagenmodule, cut to two decimals", () => {
    const transcript = [
      passed("GER-BA-12", 1.0),
      passed("GER-BA-04", 2.0),
      passed("GER-BA-09", 1.3),
      passed("GER-BA-01", 4.0),
      passed("GER-BA-07"),
    ];
    // Rest: (9 · 2,0 + 18 · 1,3) / 27 = 41,4 / 27 = 1,5333…; Fachnote 0,2 · 1,0 + 0,8 · 1,5333… = 1,4266…, cut to 1,42.
    const grade = overallGrade(hf, transcript, "standard", keySkills);
    expect(grade.grade).toBe(1.42);
  });

  it("follows the KRPO's exam rules and sets no last study semester", () => {
    expect(examProcedureOf("hf-germanistik-po2022")?.name).toBe("KRPO 2021");
    expect(studyRulesOf("hf-germanistik-po2022")?.allExamsBy).toBeNull();
  });
});

describe("B.A. Germanistik, Nebenfach", () => {
  const base = ["GER-BA-01", "GER-BA-02", "GER-BA-03", "GER-BA-13"];

  it("passes two of GER-BA-04 to -06 and one Schwerpunktmodul, 60 CP", () => {
    const check = planCheck(nf, [...base, "GER-BA-04", "GER-BA-06", "GER-BA-15"].map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.reduce((total, b) => total + b.ects, 0)).toBe(60);
  });

  it("fails with all three of GER-BA-04 to -06 in place of a Schwerpunktmodul", () => {
    const check = planCheck(nf, [...base, "GER-BA-04", "GER-BA-05", "GER-BA-06"].map(planned), [], "standard");
    expect(failing(check)).toEqual(["electives1", "electives2"]);
  });

  it("has the Hauptfach's Frist: two Grundlagenmodule by the end of the third semester", () => {
    expect(orientationOf(nf, [passed("GER-BA-02", 1.7), passed("GER-BA-03", 2.3)])).toMatchObject({
      kind: "moduleDeadline",
      ects: 12,
      met: true,
    });
  });

  it("averages the graded modules by CP without the Grundlagenmodule", () => {
    const transcript = [
      passed("GER-BA-04", 2.0),
      passed("GER-BA-05", 1.3),
      passed("GER-BA-14", 1.7),
      passed("GER-BA-01", 4.0),
    ];
    // (9 · 2,0 + 9 · 1,3 + 12 · 1,7) / 30 = 50,1 / 30 = 1,67.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.67);
  });

  it("ends the Fachgesamtnote with 30 graded CP: the ungraded Vertiefungsmodul is no part of it (BT § 8 S. 1)", () => {
    // The CP alone can't tell: `groupTotals` already left out the ungraded module's 12 CP when the group still listed its block.
    expect(gradeGroups(nf, [], "standard").map((group) => group.blocks)).toEqual([["electives1", "electives2"]]);
    expect(gradeGroups(nf, [], "standard")).toMatchObject([{ ects: 0, total: 30 }]);
    expect(gradeGroups(nf, [passed("GER-BA-04", 2.0), passed("GER-BA-13")], "standard")).toMatchObject([
      { ects: 9, total: 30 },
    ]);
  });
});

describe("Deutsch, B.Ed.", () => {
  const all = [
    "DEU-BE-1",
    "DEU-BE-2",
    "DEU-BE-3",
    "DEU-BE-4",
    "DEU-BE-5",
    "DEU-BE-6",
    "DEU-BE-7",
    "DEU-BE-8",
    "DEU-BE-9",
    "DEU-BE-10",
  ];

  it("passes 81 CP without the Bachelorarbeit, 87 with it", () => {
    expect(planCheck(bed, all.map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(bed, [...all, "DEU-BE-11"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("refuses a grade no exam gives and leaves it out of the Fachnote", () => {
    // 0,7 is no grade (AT B.Ed. § 14 Abs. 1); the Fachnote is DEU-BE-4's alone.
    const grade = overallGrade(bed, [passed("DEU-BE-8", 0.7), passed("DEU-BE-4", 2.3)], "withoutThesis");
    expect(grade.invalid).toEqual(["DEU-BE-8"]);
    expect(grade.grade).toBe(2.3);
  });

  it("counts DEU-BE-8 and -9 twice and leaves out the Grundlagenmodule and the thesis, one decimal cut", () => {
    const transcript = [
      passed("DEU-BE-4", 2.0),
      passed("DEU-BE-8", 1.0),
      passed("DEU-BE-1", 3.0),
      passed("DEU-BE-11", 1.0),
      passed("DEU-BE-7"),
    ];
    // (9 · 2,0 · 1 + 12 · 1,0 · 2) / (9 + 24) = 42 / 33 = 1,2727…, cut to 1,2.
    expect(overallGrade(bed, transcript, "withThesis").grade).toBe(1.2);
  });

  it("has every exam by the end of the 12th semester and up to 22 CP of the M.Ed. ahead", () => {
    const rules = studyRulesOf("bed-deutsch-po2022");
    expect(rules?.allExamsBy?.studySemester).toBe(12);
    expect(rules?.additional?.maxEcts).toBe(22);
    expect(examProcedureOf("bed-deutsch-po2022")?.name).toBe("AT B.Ed. 2015");
  });
});

describe("Deutsch, M.Ed.", () => {
  const modules = ["DEU-ME-1", "DEU-ME-2", "DEU-ME-3"];

  it("admits to the Masterarbeit with the area's module and the Schulpraxissemester passed (AT M.Ed. § 15 S. 1 Nr. 4 and 5)", () => {
    const admission = studyRulesOf("med-deutsch-po2022")?.thesis?.admission;
    expect(admission?.wording).toMatch(/bestandene Schulpraxissemester$/);
    expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
  });

  it("passes 28 CP, and 43 with the Masterarbeit in Deutsch", () => {
    expect(planCheck(med, modules.map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(med, [...modules, "DEU-ME-4"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("averages the three modules by CP and leaves the Masterarbeit to the Gesamtnote", () => {
    const transcript = [
      passed("DEU-ME-1", 2.3),
      passed("DEU-ME-2", 1.7),
      passed("DEU-ME-3", 1.0),
      passed("DEU-ME-4", 1.0),
    ];
    // (13 · 2,3 + 9 · 1,7 + 6 · 1,0) / 28 = 51,2 / 28 = 1,828…, cut to 1,8.
    expect(overallGrade(med, transcript, "withThesis").grade).toBe(1.8);
  });
});

describe("composed degrees", () => {
  it("B.A. Germanistik with Nebenfach BWL weighs the Hauptfach 99 against 60, cut to one decimal", () => {
    const degree = catalogOf({ programme: "hf-germanistik-po2022", parts: ["hf-germanistik-po2022", "nf-bwl-po2023"] });
    expect(degree.rules.standard?.totalEcts).toBe(180);
    const transcript = [
      passed("GER-BA-12", 1.0),
      passed("GER-BA-04", 2.3),
      passed("GER-BA-01", 1.0),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    // Hauptfach 0,2 · 1,0 + 0,8 · 2,3 = 2,04; Nebenfach (6 · 2,3 + 6 · 1,7) / 12 = 2,0; (99 · 2,04 + 60 · 2,0) / 159 = 2,0249… → 2,0.
    const grade = overallGrade(degree, transcript, degree.undecidedTrack);
    expect(grade.parts?.map((p) => p.mean)).toEqual([2.04, 2]);
    expect(grade.grade).toBe(2);
  });

  it("B.Ed. Deutsch and Wirtschaftswissenschaft, the Bachelorarbeit in Deutsch, scales 43 : 43 : 5 while the Bildungswissenschaften have no grade", () => {
    const degree = catalogOf({ programme: "bed-deutsch-po2022", parts: ["bed-deutsch-po2022", "bed-wiwi-po2015"] });
    const track = degree.tracks.find((t) => t.name === "Bachelorarbeit in Deutsch")?.id ?? "";
    const grade = overallGrade(degree, [passed("DEU-BE-4", 2.0), passed("L100", 1.3), passed("DEU-BE-11", 1.0)], track);
    // (43 · 2,0 + 43 · 1,3 + 5 · 1,0) / 91 = 146,9 / 91 = 1,614… → 1,6.
    expect(grade.grade).toBe(1.6);
  });
});
