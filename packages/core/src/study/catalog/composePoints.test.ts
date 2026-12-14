/**
 * A Nebenfach in juristischen Punkten, invented: on its own (its Gesamtnote and Zielnote in Punkten) and beside a Hauptfach in
 * German grades, where its Fachnote is cut on points and enters the Gesamtnote by the table (AT Nebenfach Rechtswissenschaft
 * § 18 (5)). Every number below is worked out by hand in the comments.
 */
import { describe, expect, it } from "vitest";
import type { ModuleState } from "../plan/status";
import type { TrackRules } from "../rules/types";
import { catalogIssues } from "../rules/check";
import { overallGrade } from "../rules/grade";
import { moduleScale } from "../rules/gradeScale";
import { targetOutlook } from "../rules/targetOutlook";
import { HF_GERMAN, NF_POINTS } from "../pointsFixtures";
import { POINTS } from "../testFixtures";
import { composedCatalog } from "./compose";
import { KRPO_2021 } from "./frames/krpo2021";

const hf = HF_GERMAN;
const nf = NF_POINTS;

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
    // At the best grade: (16,01 − 20 · 12,03 / 60) · 60 / 40 = 18,000…04 in floating point, and J2 at 18 reaches 16,01.
    expect(targetOutlook(nf, [passed("J1", 12.03)], "standard", 16.01)).toEqual({ kind: "needs", average: 18 });
    expect(overallGrade(nf, [passed("J1", 12.03), passed("J2", 18)], "standard").grade).toBe(16.01);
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

  it("leaves a thesis recognised without a grade out of the Hauptfach alone, not out of the degree", () => {
    // The Hauptfach's core and thesis weigh 1 : 1 in its Fachnote; HBA recognised without a grade leaves its half to core.
    const rules = hf.rules.standard as TrackRules;
    const halves = { ...hf, rules: { standard: { ...rules, grade: { groups: [{ blocks: ["core"], weight: 1 }, { blocks: ["thesis"], weight: 1 }] } } } };
    const split = composedCatalog(KRPO_2021, [halves, nf], []);
    const states: ModuleState[] = [{ code: "HBA", status: "recognised" }, passed("H1", 1.7), passed("J1", 14), passed("J2", 14)];
    // NF 14 → 1,0. HF core alone: (1,8 · 159 − 60 · 1,0) / 99 = 2,2848 from (54 · 1,7 + 33 · m) / 87, so m = 3,24… → 3,2.
    expect(targetOutlook(split, states, "standard", 1.8)).toEqual({ kind: "needs", average: 3.2 });
    // Check: H2 3,0 → HF 190,8 / 87 = 2,193… → 2,19 → (216,81 + 60) / 159 = 1,74… → 1,7. H2 4,0 → 2,57 → 1,9, which misses 1,8.
    expect(overallGrade(split, [...states, passed("H2", 3.0)], "standard").grade).toBe(1.7);
    expect(overallGrade(split, [...states, passed("H2", 4)], "standard").grade).toBe(1.9);
  });

  it("does the same in a degree all in German grades", () => {
    const rules = hf.rules.standard as TrackRules;
    const halves = { ...hf, rules: { standard: { ...rules, grade: { groups: [{ blocks: ["core"], weight: 1 }, { blocks: ["thesis"], weight: 1 }] } } } };
    const german = composedCatalog(KRPO_2021, [halves, { ...nf, grades: hf.grades }], []);
    const states: ModuleState[] = [{ code: "HBA", status: "recognised" }, passed("H1", 1.7), passed("J1", 1.0), passed("J2", 1.0)];
    // As above with the Nebenfach at 1,0: H2 needs 3,24… → 3,2. Spread over the whole degree, the half left by HBA made it safe.
    expect(targetOutlook(german, states, "standard", 1.8)).toEqual({ kind: "needs", average: 3.2 });
    expect(overallGrade(german, [...states, passed("H2", 4)], "standard").grade).toBe(1.9);
  });

  it("says done once everything is graded", () => {
    const all = [...HF_DONE, passed("J1", 11), passed("J2", 9.25)];
    expect(targetOutlook(degree, all, "standard", 1.9)).toEqual({ kind: "done", reached: true });
    expect(targetOutlook(degree, all, "standard", 1.8)).toEqual({ kind: "done", reached: false });
  });
});
