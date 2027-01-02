import type { GradeScale, OverallGrade } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { gradeTile } from "./gradeTile";

const GRADES: GradeScale = { steps: [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4, 5], passedUpTo: 4, decimals: 1 };
const POINTS: GradeScale = {
  kind: "points",
  max: 18,
  passedFrom: 4,
  decimals: 2,
  toGrade: [
    { from: 14, grade: 1 },
    { from: 4, grade: 4 },
    { from: 0, grade: 5 },
  ],
};
const overall = (grade: number | null, missing: string[] = []): OverallGrade => ({
  grade,
  groups: [],
  invalid: [],
  missing,
});

describe("gradeTile", () => {
  it("shows a mean in Punkten with its unit, cut to the scale's decimals, and the Zielnote in Punkten", () => {
    expect(gradeTile(overall(10.339), 14, POINTS)).toEqual({
      value: "10,33 P.",
      words: false,
      sub: "Zielnote 14 Punkte",
    });
  });

  it("shows a German grade without a unit, to the scale's decimals as Studium does", () => {
    expect(gradeTile(overall(1.8), 2, GRADES)).toEqual({ value: "1,8", words: false, sub: "Zielnote 2,0" });
    expect(gradeTile(overall(1.8), null, GRADES)).toEqual({ value: "1,8", words: false });
    expect(gradeTile(overall(1.86), null, { ...GRADES, decimals: 2 })).toEqual({ value: "1,86", words: false });
    expect(gradeTile(overall(1.86), null)).toEqual({ value: "1,86", words: false });
  });

  it("says there is no grade yet, with the grades missing or else the Zielnote below", () => {
    expect(gradeTile(overall(null, ["J1"]), 14, POINTS)).toEqual({
      value: "noch keine Note",
      words: true,
      sub: "1 Note fehlt",
    });
    expect(gradeTile(overall(null), 14, POINTS)).toEqual({
      value: "noch keine Note",
      words: true,
      sub: "Zielnote 14 Punkte",
    });
    expect(gradeTile(overall(null), null, GRADES)).toEqual({ value: "noch keine Note", words: true });
    const partial = [{ name: "Uni-Prüfung", grade: 11.47 }];
    expect(gradeTile({ ...overall(null, ["StP"]), partial }, 14, POINTS)).toEqual({
      value: "noch keine Gesamtnote",
      words: true,
      sub: "Uni-Prüfung 11,47 Punkte · 1 Note fehlt",
    });
  });

  it("says a degree with a Fachnote in Punkten has no Gesamtnote, whatever is graded or missing", () => {
    const mixed = (missing: string[]): OverallGrade => ({ ...overall(null, missing), mixedScales: true });
    expect(gradeTile(mixed(["J1"]), 2, GRADES)).toEqual({
      value: "keine Gesamtnote",
      words: true,
      sub: "1 Note fehlt",
    });
    expect(gradeTile(mixed([]), 2, GRADES)).toEqual({ value: "keine Gesamtnote", words: true });
  });
});
