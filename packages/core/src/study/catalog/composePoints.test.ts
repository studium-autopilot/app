/**
 * A Nebenfach in juristischen Punkten, invented: on its own (its Gesamtnote and Zielnote in Punkten) and beside a Hauptfach in
 * German grades, where its Fachnote is cut on points and enters the Gesamtnote by the table (AT Nebenfach Rechtswissenschaft
 * § 18 (5)). Every number below is worked out by hand in the comments.
 */
import { describe, expect, it } from "vitest";
import type { ModuleState } from "../plan/status";
import { catalogIssues } from "../rules/check";
import { overallGrade } from "../rules/grade";
import { moduleScale } from "../rules/gradeScale";
import { targetOutlook } from "../rules/targetOutlook";
import type { ModuleFacts, ProgrammeCatalog, TrackRules } from "../rules/types";
import { catalog as wiwi, POINTS } from "../testFixtures";
import { composedCatalog } from "./compose";
import { KRPO_2021 } from "./frames/krpo2021";

const module = (code: string, ects: number): ModuleFacts => ({
  code, title: code, titleEn: code, ects, graded: true, areas: [], recommendedSemester: 1, offered: ["winter"], languages: ["de"],
  assessment: "Klausur", countsTowardDegree: true,
});
const compulsory = (id: string, codes: string[], ects: number) => ({ id, name: id, ects: { min: ects, max: ects }, pool: { kind: "modules" as const, codes } });
const track = (blocks: TrackRules["blocks"], grade: TrackRules["grade"], thesis?: string): TrackRules => ({
  totalEcts: blocks.reduce((sum, block) => sum + block.ects.max, 0), regularStudySemesters: 6, maxStudySemesters: 10, additionalMaxEcts: null, blocks,
  sums: [], grade, modelPlan: blocks.map((b) => ({ kind: "block" as const, studySemester: 1, ects: b.ects.max, blocks: [b.id] })), ...(thesis ? { thesis } : {}),
});
const base = (id: string, part: ProgrammeCatalog["part"], modules: ModuleFacts[], rules: TrackRules, grades: ProgrammeCatalog["grades"]): ProgrammeCatalog => ({
  id, programme: id, university: "Universität Tübingen", department: "erfunden", faculty: "jura", part, sources: [], modules, areas: [],
  tracks: [{ id: "standard", name: id }], undecidedTrack: "standard", rules: { standard: rules }, grades, gaps: [], unchecked: [],
});
const SOURCES = [{ doc: "Erfunden", kind: "ordinance" as const }];

/** A Hauptfach of 120 CP: 99 graded with the thesis, 21 CP überfachliche Kompetenzen; German grades, Fachnote two decimals. */
const hf = base("hf-test", { frame: "krpo2021", role: "major", subject: "hauptfach", name: "Hauptfach", sources: SOURCES },
  [module("H1", 54), module("H2", 33), module("HBA", 12)],
  track([compulsory("core", ["H1", "H2"], 87), compulsory("thesis", ["HBA"], 12), { id: "keySkills", name: "ÜK", ects: { min: 21, max: 21 }, pool: { kind: "own" } }],
    { groups: [{ blocks: ["core", "thesis"], weight: 1 }] }, "HBA"),
  { ...wiwi.grades, decimals: 2 });

/** A Nebenfach of 60 CP in Punkten: J1 20 CP, J2 40 CP, its Fachnote their CP-weighted mean, two decimals, cut. */
const nf = base("nf-punkte-test", { frame: "krpo2021", role: "minor", subject: "jura", name: "Jura", sources: SOURCES },
  [module("J1", 20), module("J2", 40)], track([compulsory("core", ["J1", "J2"], 60)], { groups: [{ blocks: ["core"], weight: 1 }] }), POINTS);

const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const HF_DONE = [passed("H1", 1.7), passed("H2", 2.3), passed("HBA", 1.3)];

describe("a Nebenfach in Punkten on its own", () => {
  it("is a valid catalog whose Gesamtnote is its points mean, two decimals, cut", () => {
    expect(catalogIssues(nf)).toEqual([]);
    // (20 · 11 + 40 · 9,25) / 60 = 590 / 60 = 9,833… → 9,83
    expect(overallGrade(nf, [passed("J1", 11), passed("J2", 9.25)], "standard").grade).toBe(9.83);
  });

  it("takes a Zielnote in Punkten and asks the open modules for a mean raised, never cut, to its decimals", () => {
    const half = [passed("J1", 11)];
    // (10 − 20 · 11 / 60) / (40 / 60) = 9,5; for 10,01: 9,515 → 9,52 (9,51 would give 10,006… → 10,00).
    expect(targetOutlook(nf, half, "standard", 10)).toEqual({ kind: "needs", average: 9.5 });
    expect(targetOutlook(nf, half, "standard", 10.01)).toEqual({ kind: "needs", average: 9.52 });
    expect(targetOutlook(nf, half, "standard", 4)).toEqual({ kind: "safe" });
    expect(targetOutlook(nf, half, "standard", 18)).toEqual({ kind: "unreachable" });
    expect(targetOutlook(nf, [...half, passed("J2", 9.25)], "standard", 9.8)).toEqual({ kind: "done", reached: true });
    expect(targetOutlook(nf, [...half, passed("J2", 9.25)], "standard", 9.9)).toEqual({ kind: "done", reached: false });
    // A German Zielnote from before is off this scale.
    expect(targetOutlook(nf, half, "standard", 2.0)).toEqual({ kind: "none" });
  });

  it("refuses a passed grade below 4 Punkte or with three decimals, and takes a recognised one with decimals", () => {
    const grade = overallGrade(nf, [passed("J1", 3), passed("J2", 9.255)], "standard");
    expect(grade.invalid).toEqual(["J1", "J2"]);
    expect(overallGrade(nf, [{ code: "J1", status: "recognised", grade: 12.5 }], "standard").grade).toBe(12.5);
  });
});

describe("a Hauptfach in German grades with a Nebenfach in Punkten (KRPO 2021: 99 : 60)", () => {
  const degree = composedCatalog(KRPO_2021, [hf, nf], []);

  it("keeps each module on its part's scale", () => {
    expect(catalogIssues(degree)).toEqual([]);
    expect(degree.grades.kind).toBeUndefined();
    expect(moduleScale(degree, "J1")).toBe(POINTS);
    expect(moduleScale(degree, "H1")).toBe(degree.grades);
    expect(degree.composition?.parts.map((part) => part.scale?.modules ?? null)).toEqual([null, ["J1", "J2"]]);
  });

  it("weighs the Nebenfach's Fachnote by the grade its points convert to", () => {
    const grade = overallGrade(degree, [...HF_DONE, passed("J1", 11), passed("J2", 9.25)], "standard");
    // HF: (54 · 1,7 + 33 · 2,3 + 12 · 1,3) / 99 = 183,3 / 99 = 1,851… → 1,85. NF: 9,83 Punkte → 2,0 (9,5 bis 10,49).
    expect(grade.parts?.map((part) => [part.mean, part.own])).toEqual([[1.85, undefined], [2.0, 9.83]]);
    // (99 · 1,85 + 60 · 2,0) / 159 = 303,15 / 159 = 1,906… → 1,9
    expect(grade.grade).toBe(1.9);
  });

  it("refuses a points grade on a Hauptfach module and a German grade's limit on a Nebenfach module", () => {
    expect(overallGrade(degree, [passed("H1", 11), passed("J1", 3.5)], "standard").invalid).toEqual(["H1", "J1"]);
  });

  it("names no single mean while both parts have grades to come", () => {
    expect(targetOutlook(degree, [passed("H1", 1.7), passed("J1", 11)], "standard", 2.0)).toEqual({ kind: "mixed" });
  });

  it("asks the Hauptfach's open modules for a German mean once the Nebenfach is graded", () => {
    // Fixed: (54 · 1,7 + 60 · 2,0) / 159; open 45 / 159: (2,0 · 159 − 211,8) / 45 = 2,36 → 2,3 (the degree's one decimal).
    const states = [passed("H1", 1.7), passed("J1", 11), passed("J2", 9.25)];
    expect(targetOutlook(degree, states, "standard", 2.0)).toEqual({ kind: "needs", average: 2.3 });
  });

  it("asks the Nebenfach's open modules for the points that reach the grade it needs once the Hauptfach is graded", () => {
    const states = [...HF_DONE, passed("J1", 11)];
    // The Nebenfach needs (2,0 · 159 − 183,3) / 60 = 2,245, so 2,0: from 9,5 Punkte; J2 (9,5 · 60 − 220) / 40 = 8,75.
    expect(targetOutlook(degree, states, "standard", 2.0)).toEqual({ kind: "needs", average: 8.75, part: 1 });
    // Check: J2 8,75 → (220 + 350) / 60 = 9,5 → 2,0 → (183,15 + 120) / 159 → 1,9.
    expect(overallGrade(degree, [...states, passed("J2", 8.75)], "standard").grade).toBe(1.9);
    // 3,0 needs 4,895 from the Nebenfach: passing gives at worst 4,0; 1,0 would need better than 1,0.
    expect(targetOutlook(degree, states, "standard", 3.0)).toEqual({ kind: "safe" });
    expect(targetOutlook(degree, states, "standard", 1.0)).toEqual({ kind: "unreachable" });
  });

  it("says done once everything is graded", () => {
    const all = [...HF_DONE, passed("J1", 11), passed("J2", 9.25)];
    expect(targetOutlook(degree, all, "standard", 1.9)).toEqual({ kind: "done", reached: true });
    expect(targetOutlook(degree, all, "standard", 1.8)).toEqual({ kind: "done", reached: false });
  });
});
