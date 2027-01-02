/**
 * Grade input: the valid grades of a scale (BRPO § 19 (1) steps; juristische Punkte 0–18 with up to two decimals), grades with
 * decimals (Zielnote, recognised grades), which input a module's status asks for, and cutting decimals as the grade rules do.
 */
import { bestGrade, isPoints, passLimit, targetOn, withinScale } from "../rules/gradeScale";
import type { GradeScale, ModuleFacts } from "../rules/types";
import type { ModuleStatus } from "./status";

export type GradeInput = { kind: "empty" } | { kind: "grade"; value: number } | { kind: "invalid" };

/** Floating-point slack for comparisons and for cutting decimals (1.58 · 100 is 157.99999999999997). */
const EPSILON = 1e-9;

const twoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < EPSILON;
const POINTS_PATTERN = /^(?:0|[1-9]\d?)(\.\d{1,2})?$/;

/**
 * A grade one exam or module can have: a step of the German scale, or any two decimals where the ordinance averages (`twoDecimals`); on the points scale 0 to 18 with up to two decimals, since a
 * module of several exams has their CP-weighted mean, two decimals, the rest cut (AT Nebenfach Rechtswissenschaft § 18 (3)).
 */
export function isValidGrade(value: number, scale: GradeScale): boolean {
  if (isPoints(scale) || scale.twoDecimals) return withinScale(scale, value) && twoDecimals(value);
  return scale.steps.some((step) => Math.abs(step - value) < EPSILON);
}

/** "1,7", "1.7" or "2" → a grade on the scale; "1,1", "4,3" or "0,7" are not grades (BRPO § 19 (1)). "1,83" is one of the Z2, a mean of sixths. Points: "11", "9,25". */
export function parseGrade(text: string, scale: GradeScale): GradeInput {
  const value = text.trim().replace(",", ".");
  if (value === "") return { kind: "empty" };
  if (!(isPoints(scale) ? POINTS_PATTERN : /^\d(\.\d{1,2})?$/).test(value)) return { kind: "invalid" };
  const grade = Number(value);
  return isValidGrade(grade, scale) ? { kind: "grade", value: grade } : { kind: "invalid" };
}

/**
 * A grade with up to two decimals from the best grade to the pass limit ("2" → 2.0, "2,4"; points "9,5"): the Zielnote, and a grade
 * recognised from another university, which is taken over as it is (BRPO § 38 (4)).
 */
export function parseDecimalGrade(text: string, scale: GradeScale): GradeInput {
  const value = text.trim().replace(",", ".");
  if (value === "") return { kind: "empty" };
  if (!(isPoints(scale) ? POINTS_PATTERN : /^\d(\.\d{1,2})?$/).test(value)) return { kind: "invalid" };
  const grade = Number(value);
  const [low, high] = [bestGrade(scale), passLimit(scale)].sort((a, b) => a - b) as [number, number];
  return grade >= low - EPSILON && grade <= high + EPSILON ? { kind: "grade", value: grade } : { kind: "invalid" };
}

/**
 * The grade a module takes in a status: a grade of its scale after its own exam, any decimal grade when recognised, where an
 * empty field means "bestanden" without a grade; none for ungraded modules and other statuses.
 */
export function gradeInput(module: ModuleFacts, status: ModuleStatus): "steps" | "decimal" | "none" {
  if (!module.graded) return "none";
  if (status === "passed" || status === "failed") return "steps";
  return status === "recognised" ? "decimal" : "none";
}

/** Whether a stored grade fits `status` on `scale`; incompatible grades are cleared on status changes. */
export function isGradeCompatible(grade: number | undefined, status: ModuleStatus, scale: GradeScale): boolean {
  if (grade === undefined) return true;
  const passed = targetOn(scale, grade) !== undefined;
  if (status === "passed") return isValidGrade(grade, scale) && passed;
  if (status === "failed") return isValidGrade(grade, scale) && !passed;
  if (status === "recognised") return passed;
  return true;
}

/** Keeps `decimals` decimals and drops the rest without rounding. */
export function truncateDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.floor(value * factor + EPSILON) / factor;
}

/** Keeps `decimals` decimals and raises the rest to the next one: a points mean still needed, never one that falls short. */
export function ceilDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.ceil(value * factor - EPSILON) / factor;
}
