/**
 * The grade scales: German grades and juristische Punkte, their order, the points' table, the input on each, and the proof that
 * every bundled catalog and degree still grades as before (none of them is on points, so every path stays the German one).
 */
import { describe, expect, it } from "vitest";
import { catalogOf, partOptions, partSlot } from "../catalog/degree";
import { FRAMES } from "../catalog/frames/index";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { parseDecimalGrade, parseGrade } from "../plan/gradeInput";
import { NF_POINTS } from "../pointsFixtures";
import { catalog, POINTS } from "../testFixtures";
import { chooseShare } from "../../studyPlan/target";
import { catalogIssues } from "./check";
import type { TrackRules } from "./types";
import {
  asGoodAs,
  asGrade,
  bestGrade,
  moduleScale,
  passes,
  passLimit,
  targetAsGrade,
  targetOn,
  type PointsScale,
} from "./gradeScale";

/** Catalogs on points, which the test of the German scale below leaves out. */
const ON_POINTS: readonly string[] = ["nf-rechtswissenschaft-po2020", "stex-rechtswissenschaft-po2019"];

describe("the order of a scale", () => {
  it("has the best grade and the pass limit at opposite ends: 1,0 and 4,0, 18 and 4 Punkte", () => {
    expect([bestGrade(catalog.grades), passLimit(catalog.grades)]).toEqual([1, 4]);
    expect([bestGrade(POINTS), passLimit(POINTS)]).toEqual([18, 4]);
  });

  it("reads higher as better on points and lower as better in German grades", () => {
    expect(asGoodAs(POINTS, 11, 9.5)).toBe(true);
    expect(asGoodAs(POINTS, 9.49, 9.5)).toBe(false);
    expect(asGoodAs(catalog.grades, 1.7, 2.0)).toBe(true);
    expect(asGoodAs(catalog.grades, 2.3, 2.0)).toBe(false);
    expect([passes(POINTS, 4), passes(POINTS, 3.99), passes(catalog.grades, 4), passes(catalog.grades, 5)]).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });
});

describe("the points' table (AT § 18 (5))", () => {
  it("turns each range of points into its grade, the bounds included", () => {
    const pairs: [number, number][] = [
      [18, 1.0],
      [14, 1.0],
      [13.99, 1.3],
      [11.5, 1.3],
      [11.49, 1.7],
      [10.5, 1.7],
      [9.83, 2.0],
      [9.49, 2.3],
      [7.5, 2.7],
      [6.49, 3.3],
      [4.5, 3.7],
      [4, 4.0],
      [3.99, 5.0],
      [0, 5.0],
    ];
    for (const [points, grade] of pairs) expect(asGrade(POINTS, points), String(points)).toBe(grade);
  });

  it("is a valid table only where it falls from the top to 0 and each entry is a German grade", () => {
    const nf = NF_POINTS;
    const withTable = (toGrade: PointsScale["toGrade"]) => ({ ...nf, grades: { ...POINTS, toGrade } });
    expect(catalogIssues(nf)).toEqual([]);
    expect(catalogIssues(withTable([{ from: 14, grade: -1 }, ...POINTS.toGrade.slice(1)]))).toEqual([
      "points: toGrade entry 0 is no German grade",
    ]);
    expect(catalogIssues(withTable([...POINTS.toGrade.slice(0, -1), { from: 0, grade: 6 }]))).toEqual([
      `points: toGrade entry ${POINTS.toGrade.length - 1} is no German grade`,
    ]);
    expect(catalogIssues(withTable(POINTS.toGrade.slice(0, -1)))).toEqual([
      "points: toGrade must run from max down to 0",
    ]);
  });

  it("refuses own courses on a catalog on points: they are graded on German grades", () => {
    const rules = NF_POINTS.rules.standard as TrackRules;
    const own = {
      ...rules,
      blocks: [
        ...rules.blocks,
        { id: "own", name: "Eigene", ects: { min: 0, max: 6 }, pool: { kind: "own" as const } },
      ],
    };
    expect(catalogIssues({ ...NF_POINTS, rules: { standard: own } })).toContain(
      "points: own courses are graded on German grades only",
    );
  });

  it("leaves a German grade as it is, and returns NaN for NaN on points", () => {
    expect(asGrade(catalog.grades, 2.3)).toBe(2.3);
    expect(Number.isNaN(asGrade(POINTS, Number.NaN))).toBe(true);
  });
});

describe("grade input on points", () => {
  it("takes 0 to 18 Punkte with up to two decimals after an exam, a module's mean of several exams included", () => {
    expect(parseGrade("11", POINTS)).toEqual({ kind: "grade", value: 11 });
    expect(parseGrade("9,25", POINTS)).toEqual({ kind: "grade", value: 9.25 });
    expect(parseGrade("0", POINTS)).toEqual({ kind: "grade", value: 0 });
    expect(parseGrade("18", POINTS)).toEqual({ kind: "grade", value: 18 });
    for (const text of ["19", "9,255", "-1", "elf", "1,7,"])
      expect(parseGrade(text, POINTS), text).toEqual({ kind: "invalid" });
  });

  it("takes a Zielnote or a recognised grade from the pass limit to 18", () => {
    expect(parseDecimalGrade("9,5", POINTS)).toEqual({ kind: "grade", value: 9.5 });
    expect(parseDecimalGrade("4", POINTS)).toEqual({ kind: "grade", value: 4 });
    for (const text of ["3,5", "18,5", "2,0x"])
      expect(parseDecimalGrade(text, POINTS), text).toEqual({ kind: "invalid" });
  });

  it("drops a Zielnote typed on the other scale", () => {
    expect(targetOn(POINTS, 2.0)).toBeUndefined();
    expect(targetOn(POINTS, 12)).toBe(12);
    expect(targetOn(catalog.grades, 12)).toBeUndefined();
    expect(targetOn(catalog.grades, 1.85)).toBe(1.85);
  });
});

describe("every bundled catalog and degree not on points", () => {
  it("grades in German grades, each module on the catalog's scale", () => {
    for (const programme of PROGRAMMES.filter((p) => !ON_POINTS.includes(p.id))) {
      const own = bundledCatalog(programme.id);
      expect(own.grades.kind ?? "grade", programme.id).toBe("grade");
      for (const module of own.modules) expect(moduleScale(own, module.code)).toBe(own.grades);
    }
  });

  it("composes without a part on its own scale, so its grade, Fachnoten and outlook take the German paths", () => {
    for (const frame of FRAMES) {
      const slot = partSlot(frame);
      for (const head of PROGRAMMES.filter(
        (p) => p.part?.frame === frame.id && p.part.role === frame.slots.roles[0]?.role,
      )) {
        const picks = [null, ...(slot ? partOptions(frame, slot, [head.id]).map((p) => p.id) : [])].filter(
          (pick) => pick === null || !ON_POINTS.includes(pick),
        );
        for (const pick of picks) {
          const degree = catalogOf({ programme: head.id, parts: [head.id, ...(pick ? [pick] : [])] });
          expect(
            degree.composition?.parts.some((part) => part.scale),
            degree.id,
          ).toBe(false);
          for (const rules of Object.values(degree.rules))
            expect(
              rules.grade.parts?.some((part) => part.scale),
              degree.id,
            ).toBe(false);
        }
      }
    }
  });
});

describe("the Lernplan's share from a Zielnote in Punkten", () => {
  it("reads the Zielnote as the German grade it converts to", () => {
    // 14 Punkte → 1,0 → 60 %; 10 → 2,0 → 70 %; 4 → 4,0 → 80 %. Read as a German grade, 4 gave 80 % and 10 the default.
    expect(chooseShare(null, targetAsGrade(POINTS, 14))).toEqual({ share: 0.6, source: "targetGrade" });
    expect(chooseShare(null, targetAsGrade(POINTS, 10))).toEqual({ share: 0.7, source: "targetGrade" });
    expect(chooseShare(null, targetAsGrade(POINTS, 4))).toEqual({ share: 0.8, source: "targetGrade" });
  });

  it("takes no Zielnote typed on the other scale", () => {
    expect(chooseShare(null, targetAsGrade(POINTS, 1.3))).toEqual({ share: 0.7, source: "default" });
    expect(chooseShare(null, targetAsGrade(catalog.grades, 12))).toEqual({ share: 0.7, source: "default" });
    expect(chooseShare(null, targetAsGrade(catalog.grades, 1.3))).toEqual({ share: 0.6, source: "targetGrade" });
  });
});
