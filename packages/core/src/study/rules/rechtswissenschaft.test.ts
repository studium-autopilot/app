/**
 * The Bachelor-Nebenfach Rechtswissenschaft PO 2020 with invented students: a complete plan per Profil passes, a typical
 * Wahlpflicht mistake fails, the Fachnote in Punkten by BT § 10 worked out by hand (two decimals, cut: AT § 23 (2), § 18 (3) S. 2),
 * and a degree with a Hauptfach in German grades, which forms no Gesamtnote beside the Fachnote in Punkten (AT § 23 (1) S. 2,
 * § 18 (5): docs/study-model.md › Grade scales). No
 * Orientierungsprüfung (AT § 7, BT § 8).
 */
import { describe, expect, it } from "vitest";
import juraJson from "../../../data/catalogs/nf-rechtswissenschaft-po2020.json";
import { composedCatalog } from "../catalog/compose";
import { KRPO_2021 } from "../catalog/frames/krpo2021";
import { catalogModuleInText } from "../catalog/lookup";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { partProcedures } from "../regulations/partRules";
import { catalog as wiwi } from "../testFixtures";
import { catalogIssues } from "./check";
import { overallGrade } from "./grade";
import { moduleScale } from "./gradeScale";
import { planCheck } from "./plan";
import { targetOutlook } from "./targetOutlook";
import type { ModuleFacts, ProgrammeCatalog } from "./types";

const jura = juraJson as unknown as ProgrammeCatalog;
const J = (code: string) => `JURNF-${code}`;
const planned = (code: string): ModuleState => ({ code: J(code), status: "planned" });
const passed = (code: string, grade: number): ModuleState => ({ code: J(code), status: "passed", grade });

describe("Nebenfach Rechtswissenschaft PO 2020", () => {
  it("is a valid catalog on Punkten, bundled, with its own general part and no Orientierungsprüfung", () => {
    expect(catalogIssues(jura)).toEqual([]);
    expect(bundledCatalog("nf-rechtswissenschaft-po2020").grades).toEqual(jura.grades);
    expect(jura.grades.kind).toBe("points");
    expect(examProcedureOf(jura.id)?.passing).toMatchObject({ passedFrom: 4, averageDecimals: 2, averageCut: true });
    expect(studyRulesOf(jura.id)?.grade).toMatchObject({ decimals: 2, cut: true });
    for (const track of jura.tracks) expect(jura.rules[track.id]?.orientation).toBeUndefined();
  });

  it("passes a complete plan in each Profil: a large Wahlpflicht module, or a small one with Grundlagen des Rechts", () => {
    expect(planCheck(jura, ["A", "Z1", "Z2", "Z3.1", "Z4"].map(planned), [], "civil").ok).toBe(true);
    expect(planCheck(jura, ["A", "St1", "St2", "St3.4", "G", "St4"].map(planned), [], "criminal").ok).toBe(true);
    expect(planCheck(jura, ["A", "Ö1", "Ö2", "Ö3.6", "G", "Ö4"].map(planned), [], "public").ok).toBe(true);
  });

  it("fails a small module without Grundlagen des Rechts, and a large and a small module together", () => {
    expect(planCheck(jura, ["A", "Z1", "Z2", "Z3.2", "Z4"].map(planned), [], "civil").ok).toBe(false);
    expect(planCheck(jura, ["A", "Ö1", "Ö2", "Ö3.1", "Ö3.2", "Ö4"].map(planned), [], "public").ok).toBe(false);
  });

  it("weighs the modules by BT § 10 and cuts the Fachnote after two decimals", () => {
    // Zivilrecht, large: 0,10 · 11 + 0,16 · 9 + 0,20 · 8,5 + 0,24 · 12 + 0,30 · 10,33 = 10,219 → 10,21 (rounding would say 10,22).
    const civil = [passed("A", 11), passed("Z1", 9), passed("Z2", 8.5), passed("Z3.1", 12), passed("Z4", 10.33)];
    expect(overallGrade(jura, civil, "civil").grade).toBe(10.21);
    // Strafrecht, small with G: 0,10 · 6 + 0,16 · 7,5 + 0,20 · 9 + 0,14 · 8 + 0,10 · 12 + 0,30 · 11 = 9,22.
    const criminal = [
      passed("A", 6),
      passed("St1", 7.5),
      passed("St2", 9),
      passed("St3.4", 8),
      passed("G", 12),
      passed("St4", 11),
    ];
    expect(overallGrade(jura, criminal, "criminal").grade).toBe(9.22);
    // Öffentliches Recht, large: 0,10 · 14 + 0,16 · 12 + 0,20 · 13,5 + 0,24 · 15 + 0,30 · 16 = 14,42.
    const publicLaw = [passed("A", 14), passed("Ö1", 12), passed("Ö2", 13.5), passed("Ö3.5", 15), passed("Ö4", 16)];
    expect(overallGrade(jura, publicLaw, "public").grade).toBe(14.42);
  });

  it("keeps the shares exact while only some grades are in", () => {
    // (0,10 · 11 + 0,16 · 9) / 0,26 = 2,54 / 0,26 = 9,769… → 9,76
    expect(overallGrade(jura, [passed("A", 11), passed("Z1", 9)], "civil").grade).toBe(9.76);
  });

  it("refuses a passed grade below 4 Punkte", () => {
    expect(overallGrade(jura, [passed("A", 3), passed("Z1", 4)], "civil").invalid).toEqual([J("A")]);
  });

  it("asks the open modules for a mean in Punkten", () => {
    // A Zielnote of 10 with the large module planned: (10 − 2,54) / 0,74 = 10,081… → 10,09 Punkte, raised so it never falls short.
    const states = [passed("A", 11), passed("Z1", 9), ...["Z2", "Z3.1", "Z4"].map(planned)];
    expect(targetOutlook(jura, states, "civil", 10)).toEqual({ kind: "needs", average: 10.09 });
    // Even before the Wahlpflicht is chosen, its 24 % (sum.min = 12 CP at factor 2) stays in the outlook: (10 − 2,54) / 0,74 = 10,09.
    expect(targetOutlook(jura, [passed("A", 11), passed("Z1", 9)], "civil", 10)).toEqual({
      kind: "needs",
      average: 10.09,
    });
  });

  it("finds a module by the code a title prints, never by A or G alone", () => {
    expect(catalogModuleInText(jura, "Kolloquium Z3.1 Erbrecht")?.code).toBe(J("Z3.1"));
    expect(catalogModuleInText(jura, "Ö1 Staatsorganisationsrecht (Grundkurs)")?.code).toBe(J("Ö1"));
    expect(catalogModuleInText(jura, "Übung A, Gruppe G")).toBeNull();
  });
});

/** An invented KRPO Hauptfach: 99 graded CP with its thesis and 21 CP überfachliche Kompetenzen; German grades, two decimals. */
const module = (code: string, ects: number): ModuleFacts => ({
  code,
  title: code,
  titleEn: code,
  ects,
  graded: true,
  areas: [],
  recommendedSemester: 1,
  offered: ["winter"],
  languages: ["de"],
  assessment: "Klausur",
  countsTowardDegree: true,
});
const compulsory = (id: string, codes: string[], ects: number) => ({
  id,
  name: id,
  ects: { min: ects, max: ects },
  pool: { kind: "modules" as const, codes },
});
const hf: ProgrammeCatalog = {
  id: "hf-erfunden-test",
  programme: "B.A. Erfunden",
  university: "Universität Tübingen",
  department: "erfunden",
  faculty: "phil",
  part: {
    frame: "krpo2021",
    role: "major",
    subject: "erfunden",
    name: "Erfunden",
    sources: [{ doc: "Erfunden", kind: "ordinance" }],
  },
  sources: [],
  modules: [module("H1", 54), module("H2", 33), module("HBA", 12)],
  areas: [],
  tracks: [{ id: "standard", name: "B.A. Erfunden" }],
  undecidedTrack: "standard",
  rules: {
    standard: {
      totalEcts: 120,
      regularStudySemesters: 6,
      maxStudySemesters: 10,
      additionalMaxEcts: null,
      blocks: [
        compulsory("core", ["H1", "H2"], 87),
        compulsory("thesis", ["HBA"], 12),
        { id: "keySkills", name: "ÜK", ects: { min: 21, max: 21 }, pool: { kind: "own" } },
      ],
      sums: [],
      grade: { groups: [{ blocks: ["core", "thesis"], weight: 1 }] },
      thesis: "HBA",
      modelPlan: [{ kind: "block", studySemester: 1, ects: 120, blocks: ["core", "thesis", "keySkills"] }],
    },
  },
  grades: { ...wiwi.grades, decimals: 2 },
  gaps: [],
  unchecked: [],
};

describe("a KRPO Hauptfach with the Nebenfach Rechtswissenschaft (99 : 60)", () => {
  const degree = composedCatalog(KRPO_2021, [hf, jura], []);
  const hfDone: ModuleState[] = [
    { code: "H1", status: "passed", grade: 1.7 },
    { code: "H2", status: "passed", grade: 2.3 },
    { code: "HBA", status: "passed", grade: 1.3 },
  ];

  it("composes with a track per Profil, the Nebenfach's modules in Punkten under their own general part", () => {
    expect(catalogIssues(degree)).toEqual([]);
    expect(degree.tracks.map((t) => t.id)).toEqual(["civil", "criminal", "public"]);
    expect(moduleScale(degree, J("St1")).kind).toBe("points");
    expect(moduleScale(degree, "H1").kind).toBeUndefined();
    expect(partProcedures(degree).map((part) => part.procedure.id)).toContain("jura-nf2020");
  });

  it("forms no Gesamtnote and keeps the Fachnote in Punkten, cut to two decimals", () => {
    const criminal = [
      passed("A", 6),
      passed("St1", 7.5),
      passed("St2", 9),
      passed("St3.4", 8),
      passed("G", 12),
      passed("St4", 11),
    ];
    const grade = overallGrade(degree, [...hfDone, ...criminal], "criminal");
    // Hauptfach (54 · 1,7 + 33 · 2,3 + 12 · 1,3) / 99 = 1,851… → 1,85; Nebenfach 9,22 Punkte, as on its own above.
    expect(grade.parts?.map((part) => part.mean)).toEqual([1.85, 9.22]);
    expect(grade).toMatchObject({ grade: null, mixedScales: true });
    expect(targetOutlook(degree, [...hfDone, ...criminal], "criminal", 2.0)).toEqual({ kind: "none" });
  });

  it("names where the AT leaves the Gesamtnote, for the line that says why there is none", () => {
    expect(studyRulesOf(jura.id)?.grade.inDegree?.sources.map((source) => [source.ref, source.page])).toEqual([
      ["§ 23 Abs. 1 S. 2", "S. 49"],
      ["§ 18 Abs. 5", "S. 47"],
    ]);
  });
});
