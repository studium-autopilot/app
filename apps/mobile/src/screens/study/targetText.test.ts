import { describe, expect, it } from "vitest";
import { catalogOf, type GradeScale } from "@studium-autopilot/core";
import {
  isGradeCompatible,
  NO_OUTLOOK,
  outlookText,
  ownCourseGradeField,
  ownCourseGradeText,
  targetRowDetail,
  validateModuleGrade,
} from "./targetText";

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

describe("outlookText", () => {
  it("says the Zielnote's outlook as before for a single programme or a degree with every part", () => {
    expect(outlookText({ kind: "needs", average: 1.84 }, GRADES)).toBe("Im Schnitt 1,8 in den übrigen Modulen nötig");
    expect(outlookText({ kind: "done", reached: true }, GRADES)).toBe("Erreicht");
    expect(outlookText({ kind: "done", reached: true }, GRADES, [], true)).toMatch(/^Erreicht\s·\sgeschätzt$/);
    expect(outlookText({ kind: "none" }, GRADES, [], true)).not.toContain("geschätzt");
    expect(outlookText({ kind: "done", reached: false }, GRADES, [])).toBe("Nicht erreicht");
    expect(outlookText({ kind: "safe" }, GRADES)).toBe("Sicher: Bestehen reicht");
  });

  it("says every conclusion only for the parts in the app while one is missing, never for the degree (CodeRabbit, #71)", () => {
    // B.Ed. with the second subject missing: the loaded parts have no open grade left, the subject still does.
    expect(outlookText({ kind: "done", reached: true }, GRADES, ["subject"])).toBe(
      "Ohne Zweites Fach gerechnet: erreicht",
    );
    expect(outlookText({ kind: "done", reached: false }, GRADES, ["subject"])).toBe(
      "Ohne Zweites Fach gerechnet: nicht erreicht",
    );
    expect(outlookText({ kind: "unreachable" }, GRADES, ["subject"])).toBe(
      "Ohne Zweites Fach gerechnet: nicht mehr erreichbar, auch nicht mit lauter 1,0",
    );
    expect(outlookText({ kind: "needs", average: 2.35 }, GRADES, ["minor"])).toBe(
      "Ohne Nebenfach gerechnet: im Schnitt 2,3 in den übrigen Modulen nötig",
    );
    expect(outlookText({ kind: "safe" }, GRADES, ["subject", "education"])).toBe(
      "Ohne Zweites Fach und Bildungswissenschaften gerechnet: sicher, Bestehen reicht",
    );
  });

  it("keeps the hint before the first grade as it is", () => {
    expect(outlookText({ kind: "none" }, GRADES, ["subject"])).toBe("Ab der ersten Note steht hier der nötige Schnitt");
  });

  it("says a mean in Punkten on the points scale", () => {
    expect(outlookText({ kind: "needs", average: 10.09 }, POINTS)).toBe(
      "Im Schnitt 10,09 Punkte in den übrigen Modulen nötig",
    );
    expect(outlookText({ kind: "unreachable" }, POINTS)).toBe(
      "Nicht mehr erreichbar, auch nicht mit lauter 18 Punkten",
    );
  });
});

describe("targetRowDetail", () => {
  it("promises Studium's Schnitt only where the degree has a Gesamtnote", () => {
    const bed = catalogOf({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015"] });
    expect(targetRowDetail(bed)).toBe("Studium zeigt, welcher Schnitt dafür nötig ist");
    // The subject part put on points, as `compose` marks one (no bundled degree has a part in Punkten).
    const parts = bed.composition!.parts.map((part, index) =>
      index === 0 ? { ...part, scale: { grades: POINTS, modules: ["L100"] } } : part,
    );
    expect(targetRowDetail({ composition: { ...bed.composition!, parts } })).toBe(NO_OUTLOOK);
  });
});

describe("validateModuleGrade & isGradeCompatible", () => {
  it("accepts passing grades for passed and rejects failing ones on both scales", () => {
    expect(validateModuleGrade("2,3", "passed", GRADES)).toEqual({ kind: "grade", value: 2.3 });
    expect(validateModuleGrade("4,0", "passed", GRADES)).toEqual({ kind: "grade", value: 4 });
    expect(validateModuleGrade("5,0", "passed", GRADES)).toMatchObject({
      kind: "invalid",
      problem: expect.stringContaining("1,0 bis 4,0"),
    });
    expect(validateModuleGrade("2,4", "passed", GRADES)).toMatchObject({ kind: "invalid" });

    expect(validateModuleGrade("4", "passed", POINTS)).toEqual({ kind: "grade", value: 4 });
    expect(validateModuleGrade("11,25", "passed", POINTS)).toEqual({ kind: "grade", value: 11.25 });
    expect(validateModuleGrade("3,5", "passed", POINTS)).toMatchObject({
      kind: "invalid",
      problem: expect.stringContaining("4 bis 18"),
    });
    expect(validateModuleGrade("0", "passed", POINTS)).toMatchObject({
      kind: "invalid",
      problem: expect.stringContaining("4 bis 18"),
    });
  });

  it("accepts failing grades for failed and rejects passing ones on both scales", () => {
    expect(validateModuleGrade("5,0", "failed", GRADES)).toEqual({ kind: "grade", value: 5 });
    expect(validateModuleGrade("1,0", "failed", GRADES)).toMatchObject({
      kind: "invalid",
      problem: expect.stringContaining("5,0"),
    });
    expect(validateModuleGrade("4,0", "failed", GRADES)).toMatchObject({
      kind: "invalid",
      problem: expect.stringContaining("5,0"),
    });

    expect(validateModuleGrade("0", "failed", POINTS)).toEqual({ kind: "grade", value: 0 });
    expect(validateModuleGrade("3,99", "failed", POINTS)).toEqual({ kind: "grade", value: 3.99 });
    expect(validateModuleGrade("4", "failed", POINTS)).toMatchObject({
      kind: "invalid",
      problem: expect.stringContaining("unter 4"),
    });
    expect(validateModuleGrade("18", "failed", POINTS)).toMatchObject({
      kind: "invalid",
      problem: expect.stringContaining("unter 4"),
    });
  });

  it("accepts passing decimal grades for recognised and empty strings for any graded status", () => {
    expect(validateModuleGrade("2,4", "recognised", GRADES)).toEqual({ kind: "grade", value: 2.4 });
    expect(validateModuleGrade("5,0", "recognised", GRADES)).toMatchObject({ kind: "invalid" });
    expect(validateModuleGrade("9,5", "recognised", POINTS)).toEqual({ kind: "grade", value: 9.5 });
    expect(validateModuleGrade("3", "recognised", POINTS)).toMatchObject({ kind: "invalid" });
    expect(validateModuleGrade("", "passed", GRADES)).toEqual({ kind: "empty" });
    expect(validateModuleGrade("", "failed", POINTS)).toEqual({ kind: "empty" });
  });

  it("flags stored grades that conflict with a status change so setStatus clears them", () => {
    expect(isGradeCompatible(5, "passed", GRADES)).toBe(false);
    expect(isGradeCompatible(1.7, "failed", GRADES)).toBe(false);
    expect(isGradeCompatible(2.4, "passed", GRADES)).toBe(false);
    expect(isGradeCompatible(5, "recognised", GRADES)).toBe(false);
    expect(isGradeCompatible(2.0, "passed", GRADES)).toBe(true);
    expect(isGradeCompatible(1.7, "recognised", GRADES)).toBe(true);
    expect(isGradeCompatible(5, "failed", GRADES)).toBe(true);

    expect(isGradeCompatible(3, "passed", POINTS)).toBe(false);
    expect(isGradeCompatible(10, "failed", POINTS)).toBe(false);
    expect(isGradeCompatible(3, "failed", POINTS)).toBe(true);
    expect(isGradeCompatible(10, "passed", POINTS)).toBe(true);
    expect(isGradeCompatible(undefined, "passed", GRADES)).toBe(true);
  });
});

describe("ownCourseGradeText & ownCourseGradeField", () => {
  it("uses scale-aware labels and hints on German grades and points", () => {
    expect(ownCourseGradeText(1.7, GRADES)).toBe("Note 1,7");
    expect(ownCourseGradeField(GRADES)).toEqual({
      label: "Note (leer: unbenotet)",
      example: "z. B. 2,0",
      problem: "Eine Note von 1,0 bis 4,0.",
    });
    expect(ownCourseGradeText(11.5, POINTS)).toBe("11,5 Punkte");
    expect(ownCourseGradeField(POINTS)).toEqual({
      label: "Punkte (leer: unbenotet)",
      example: "z. B. 9,5",
      problem: "Punkte von 4 bis 18.",
    });
  });
});
