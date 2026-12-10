/**
 * Grade input: the valid grade steps of the catalog's scale (BRPO § 19 (1)), grades with decimals (Zielnote, recognised grades),
 * which input a module's status asks for, and cutting decimals as the grade rules do.
 */
import type { ModuleFacts, ProgrammeCatalog } from "../rules/types";
import type { ModuleStatus } from "./status";

export type GradeInput = { kind: "empty" } | { kind: "grade"; value: number } | { kind: "invalid" };

/** Floating-point slack for comparisons and for cutting decimals (1.58 · 100 is 157.99999999999997). */
const EPSILON = 1e-9;

export function isValidGrade(value: number, steps: readonly number[]): boolean {
  return steps.some((step) => Math.abs(step - value) < EPSILON);
}

/** "1,7", "1.7" or "2" → a grade on the scale; "1,1", "4,3" or "0,7" are not grades (BRPO § 19 (1)). */
export function parseGrade(text: string, steps: readonly number[]): GradeInput {
  const value = text.trim().replace(",", ".");
  if (value === "") return { kind: "empty" };
  if (!/^\d(\.\d)?$/.test(value)) return { kind: "invalid" };
  const grade = Number(value);
  return isValidGrade(grade, steps) ? { kind: "grade", value: grade } : { kind: "invalid" };
}

/**
 * A grade with up to two decimals from the best grade to the pass limit ("2" → 2.0, "2,4"): the Zielnote, and a grade recognised
 * from another university, which is taken over as it is (BRPO § 38 (4)).
 */
export function parseDecimalGrade(text: string, scale: ProgrammeCatalog["grades"]): GradeInput {
  const value = text.trim().replace(",", ".");
  if (value === "") return { kind: "empty" };
  if (!/^\d(\.\d{1,2})?$/.test(value)) return { kind: "invalid" };
  const grade = Number(value);
  return grade >= Math.min(...scale.steps) - EPSILON && grade <= scale.passedUpTo + EPSILON ? { kind: "grade", value: grade } : { kind: "invalid" };
}

/**
 * The grade a module takes in a status: a grade step after its own exam (every module ends in one exam), any decimal grade when
 * recognised, where an empty field means "bestanden" without a grade; none for ungraded modules and other statuses.
 */
export function gradeInput(module: ModuleFacts, status: ModuleStatus): "steps" | "decimal" | "none" {
  if (!module.graded) return "none";
  if (status === "passed" || status === "failed") return "steps";
  return status === "recognised" ? "decimal" : "none";
}

/** Keeps `decimals` decimals and drops the rest without rounding. */
export function truncateDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.floor(value * factor + EPSILON) / factor;
}
