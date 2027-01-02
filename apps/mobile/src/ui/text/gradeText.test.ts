import { bundledCatalog, examProcedureOf, type ExamProcedure, type GradeScale } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examRuleGroups } from "../../screens/dates/examRules";
import { averageOn, gradeDraft, markLabel, markValue, targetHint, typedGrade } from "./gradeText";

const GERMAN = bundledCatalog().grades;
const POINTS: GradeScale = {
  kind: "points",
  max: 18,
  passedFrom: 4,
  decimals: 2,
  toGrade: [
    { from: 4, grade: 4 },
    { from: 0, grade: 5 },
  ],
};

describe("a grade on its scale", () => {
  it("writes German grades as before", () => {
    expect([
      markLabel(2.3, GERMAN),
      markValue(2.3, GERMAN),
      typedGrade(1.85, GERMAN),
      gradeDraft(2, GERMAN),
      averageOn(1.7666, GERMAN, 2),
    ]).toEqual(["Note 2,3", "2,3", "1,85", "2,0", "1,76"]);
    expect(targetHint(GERMAN)).toEqual({ example: "z. B. 2,0", problem: "Eine Note von 1,0 bis 4,0." });
  });

  it("writes Punkte with their word, decimals only where there are some, an average cut to two", () => {
    expect([markLabel(11, POINTS), markLabel(9.25, POINTS), markLabel(1, POINTS), markValue(9.5, POINTS)]).toEqual([
      "11 Punkte",
      "9,25 Punkte",
      "1 Punkt",
      "9,5 P.",
    ]);
    expect([typedGrade(12, POINTS), gradeDraft(9.5, POINTS), averageOn(9.8333, POINTS)]).toEqual([
      "12 Punkte",
      "9,5",
      "9,83 Punkte",
    ]);
    expect(targetHint(POINTS)).toEqual({ example: "z. B. 9,5", problem: "Punkte von 4 bis 18." });
  });
});

describe("the exam rules of a general part on points", () => {
  const brpo = examProcedureOf("ecoba-po2023") as ExamProcedure;
  const onPoints: ExamProcedure = {
    ...brpo,
    passing: { sources: brpo.passing.sources, passedFrom: 4, averageDecimals: 2, averageCut: true },
  };
  const texts = (procedure: ExamProcedure) =>
    examRuleGroups(procedure, bundledCatalog("ecoba-po2023")).flatMap((group) =>
      group.lines.map((line) => line.text.replace(/\u00a0/g, " ")),
    );

  it("pass from 4 Punkte and fail with 0 Punkte", () => {
    expect(texts(onPoints)).toContain("Bestanden ab 4 Punkten; Schnitte mit 2 Nachkommastellen, abgeschnitten");
    expect(texts(onPoints).some((text) => text.includes("5,0"))).toBe(false);
    expect(texts(onPoints).filter((text) => text.includes("0 Punkte")).length).toBeGreaterThan(0);
  });

  it("stay as they were on German grades", () => {
    expect(texts(brpo).some((text) => text.startsWith("Bestanden bis 4,0;"))).toBe(true);
    expect(texts(brpo).some((text) => text.endsWith(": 5,0"))).toBe(true);
  });
});
