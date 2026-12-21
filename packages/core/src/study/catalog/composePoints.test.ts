/**
 * A Nebenfach in juristischen Punkten, invented: on its own (its Gesamtnote and Zielnote in Punkten) and beside a Hauptfach in
 * German grades, where its Fachnote is cut on points and the degree forms no Gesamtnote: no ordinance says at which step Punkte
 * become a German grade (docs/study-model.md › Grade scales). Every number below is worked out by hand in the comments.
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
    // At the pass limit: (4 − 20 · 4 / 60) · 60 / 40 = 4,000…01 in floating point; any pass reaches a Zielnote of 4.
    expect(targetOutlook(nf, [passed("J1", 4)], "standard", 4)).toEqual({ kind: "safe" });
    expect(targetOutlook(nf, [passed("J1", 4.09)], "standard", 4.03)).toEqual({ kind: "safe" });
    // A German Zielnote from before is off this scale.
    expect(targetOutlook(nf, half, "standard", 2.0)).toEqual({ kind: "none" });
  });

  it("raises a Zielnote finer than the Gesamtnote's decimals to the next one it can end on, as the cut lowers a points grade", () => {
    const coarse = { ...nf, grades: { ...POINTS, decimals: 1 } };
    // 10,05 on one decimal needs a cut grade of 10,1: (10,1 − 20 · 9,96 / 60) · 60 / 40 = 10,17 → 10,2.
    expect(targetOutlook(coarse, [passed("J1", 9.96)], "standard", 10.05)).toEqual({ kind: "needs", average: 10.2 });
    expect(overallGrade(coarse, [passed("J1", 9.96), passed("J2", 10.2)], "standard").grade).toBe(10.1);
    // Solving for 10,05 itself gave 10,095 → 10,1, whose 10,053… is cut to 10,0 and misses the Zielnote.
    expect(overallGrade(coarse, [passed("J1", 9.96), passed("J2", 10.1)], "standard").grade).toBe(10);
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

  it("forms no Gesamtnote and keeps each Fachnote on its own scale", () => {
    const grade = overallGrade(degree, [...HF_DONE, passed("J1", 11), passed("J2", 9.25)], "standard");
    // HF: (54 · 1,7 + 33 · 2,3 + 12 · 1,3) / 99 = 183,3 / 99 = 1,851… → 1,85. NF: (20 · 11 + 40 · 9,25) / 60 = 9,833… → 9,83 Punkte.
    expect(grade.parts?.map((part) => part.mean)).toEqual([1.85, 9.83]);
    expect(grade.grade).toBeNull();
    expect(grade.mixedScales).toBe(true);
    // Nor while only the Hauptfach has grades: the Nebenfach's Fachnote would still enter it.
    expect(overallGrade(degree, HF_DONE, "standard")).toMatchObject({ grade: null, mixedScales: true });
  });

  it("refuses a points grade on a Hauptfach module and a German grade's limit on a Nebenfach module", () => {
    expect(overallGrade(degree, [passed("H1", 11), passed("J1", 3.5)], "standard").invalid).toEqual(["H1", "J1"]);
  });

  it("has no Zielnote outlook, however far either part is graded", () => {
    for (const states of [
      [passed("H1", 1.7), passed("J1", 11)],
      [passed("H1", 1.7), passed("J1", 11), passed("J2", 9.25)],
      [...HF_DONE, passed("J1", 11)],
      [...HF_DONE, passed("J1", 11), passed("J2", 9.25)],
    ]) {
      expect(targetOutlook(degree, states, "standard", 2.0)).toEqual({ kind: "none" });
    }
  });
});

describe("a degree all in German grades", () => {
  const hfRules = hf.rules.standard as TrackRules;
  const halves = {
    ...hf,
    rules: {
      standard: {
        ...hfRules,
        grade: {
          groups: [
            { blocks: ["core"], weight: 1 },
            { blocks: ["thesis"], weight: 1 },
          ],
        },
      },
    },
  };

  it("leaves a thesis recognised without a grade out of the Hauptfach alone, not out of the degree", () => {
    // The Hauptfach's core and thesis weigh 1 : 1 in its Fachnote; HBA recognised without a grade leaves its half to core.
    const german = composedCatalog(KRPO_2021, [halves, { ...nf, grades: hf.grades }], []);
    const states: ModuleState[] = [
      { code: "HBA", status: "recognised" },
      passed("H1", 1.7),
      passed("J1", 1.0),
      passed("J2", 1.0),
    ];
    // NF 1,0. HF core alone: (1,8 · 159 − 60 · 1,0) / 99 = 2,2848 from (54 · 1,7 + 33 · m) / 87, so m = 3,24… → 3,2. Spread
    // over the whole degree, the half left by HBA made it safe.
    expect(targetOutlook(german, states, "standard", 1.8)).toEqual({ kind: "needs", average: 3.2 });
    // Check: H2 3,0 → HF 190,8 / 87 = 2,193… → 2,19 → (216,81 + 60) / 159 = 1,74… → 1,7. H2 4,0 → 2,57 → 1,9, which misses 1,8.
    expect(overallGrade(german, [...states, passed("H2", 3.0)], "standard").grade).toBe(1.7);
    expect(overallGrade(german, [...states, passed("H2", 4)], "standard").grade).toBe(1.9);
  });
});
