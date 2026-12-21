import { describe, expect, it } from "vitest";
import { catalogModule } from "../catalog/lookup";
import { catalog, POINTS } from "../testFixtures";
import { gradeInput, isValidGrade, parseDecimalGrade, parseGrade, truncateDecimals } from "./gradeInput";

const grades = catalog.grades;

describe("grade input (BRPO § 19 (1))", () => {
  it("accepts the grade steps with comma or point", () => {
    expect(parseGrade("1,7", grades)).toEqual({ kind: "grade", value: 1.7 });
    expect(parseGrade(" 2.3 ", grades)).toEqual({ kind: "grade", value: 2.3 });
    expect(parseGrade("2", grades)).toEqual({ kind: "grade", value: 2 });
    expect(parseGrade("5,0", grades)).toEqual({ kind: "grade", value: 5 });
    expect(parseGrade("", grades)).toEqual({ kind: "empty" });
  });

  it("rejects values between the steps and the excluded grades (bug #19)", () => {
    for (const text of ["1,1", "3,9", "0,7", "4,3", "4,7", "5,3", "1,75", "bestanden"]) {
      expect(parseGrade(text, grades), text).toEqual({ kind: "invalid" });
    }
  });

  it("takes a Zielnote or a recognised grade from 1.0 to 4.0 with up to two decimals", () => {
    const scale = catalog.grades;
    expect(parseDecimalGrade("2", scale)).toEqual({ kind: "grade", value: 2 });
    expect(parseDecimalGrade("1,85", scale)).toEqual({ kind: "grade", value: 1.85 });
    expect(parseDecimalGrade("2,4", scale)).toEqual({ kind: "grade", value: 2.4 });
    expect(parseDecimalGrade("", scale)).toEqual({ kind: "empty" });
    for (const text of ["4,5", "0,9", "5", "1,234", "zwei"])
      expect(parseDecimalGrade(text, scale), text).toEqual({ kind: "invalid" });
  });

  it("asks for a grade step after an exam, any decimal grade when recognised, nothing otherwise (bug B1)", () => {
    const b110 = catalogModule(catalog, "B110");
    const sq100 = catalogModule(catalog, "SQ100");
    if (!b110 || !sq100) throw new Error("catalog");
    expect(gradeInput(b110, "passed")).toBe("steps");
    expect(gradeInput(b110, "failed")).toBe("steps");
    expect(gradeInput(b110, "recognised")).toBe("decimal");
    expect(gradeInput(b110, "running")).toBe("none");
    expect(gradeInput(sq100, "passed")).toBe("none");
  });

  it("cuts decimals without rounding, robust against binary fractions", () => {
    expect(truncateDecimals(1.7228, 2)).toBe(1.72);
    expect(truncateDecimals(1.58, 2)).toBe(1.58);
    expect(truncateDecimals(1.999, 2)).toBe(1.99);
  });

  it("rejects leading zeros on the points scale while accepting 0 and 0.x, and checks two-decimal precision with EPSILON", () => {
    expect(parseGrade("0", POINTS)).toEqual({ kind: "grade", value: 0 });
    expect(parseGrade("0,5", POINTS)).toEqual({ kind: "grade", value: 0.5 });
    expect(parseGrade("0.25", POINTS)).toEqual({ kind: "grade", value: 0.25 });
    for (const text of ["00", "01", "04.5", "00,5"]) {
      expect(parseGrade(text, POINTS), text).toEqual({ kind: "invalid" });
      expect(parseDecimalGrade(text, POINTS), text).toEqual({ kind: "invalid" });
    }
    expect(isValidGrade(1.58, POINTS)).toBe(true);
    expect(isValidGrade(1.00000001, POINTS)).toBe(false);
  });
});
