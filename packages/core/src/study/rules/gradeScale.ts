/**
 * A grade scale's order and conversion (docs/study-model.md › Grade scales): German grades, where 1,0 is best and 4,0 the last
 * that passes, and juristische Punkte, where 18 is best and 4 the last that passes. Every comparison of grades goes through here,
 * so no rule reads "lower is better" into a scale where higher is.
 */
import type { ModuleCode } from "../../moduleCode";
import type { GradeScale, ProgrammeCatalog } from "./types";

export type PointsScale = Extract<GradeScale, { kind: "points" }>;

/** Floating-point slack, as in `gradeInput`. */
const EPSILON = 1e-9;

export const isPoints = (scale: GradeScale): scale is PointsScale => scale.kind === "points";

/** The best grade: 1,0, or 18 Punkte. */
export function bestGrade(scale: GradeScale): number {
  return isPoints(scale) ? scale.max : Math.min(...scale.steps);
}

/** The last grade that passes: 4,0, or 4 Punkte. */
export function passLimit(scale: GradeScale): number {
  return isPoints(scale) ? scale.passedFrom : scale.passedUpTo;
}

/** Whether `value` is at least as good as `than`. */
export function asGoodAs(scale: GradeScale, value: number, than: number): boolean {
  return isPoints(scale) ? value >= than - EPSILON : value <= than + EPSILON;
}

/** Whether a grade passes. */
export const passes = (scale: GradeScale, value: number): boolean => asGoodAs(scale, value, passLimit(scale));

/** Whether a grade lies on the scale at all, failing grades included (1,0 to 5,0; 0 to 18 Punkte). */
export function withinScale(scale: GradeScale, value: number): boolean {
  if (isPoints(scale)) return value >= -EPSILON && value <= scale.max + EPSILON;
  return value >= Math.min(...scale.steps) - EPSILON && value <= Math.max(...scale.steps) + EPSILON;
}

/** A grade as a German grade: itself, or the points' entry of `toGrade`. */
export function asGrade(scale: GradeScale, value: number): number {
  if (!isPoints(scale)) return value;
  const entry = scale.toGrade.find((e) => value >= e.from - EPSILON) ?? scale.toGrade[scale.toGrade.length - 1];
  return entry?.grade ?? value;
}

/** The fewest points that `asGrade` turns into `grade` or better; null where none do (better than the table's best). */
export function pointsFor(scale: PointsScale, grade: number): number | null {
  const reaching = scale.toGrade.filter((e) => e.grade <= grade + EPSILON);
  return reaching.length > 0 ? Math.min(...reaching.map((e) => e.from)) : null;
}

/** The scale a module's grade is on: its part's in a degree whose parts grade on different scales, else the catalog's. */
export function moduleScale(catalog: Pick<ProgrammeCatalog, "grades" | "composition">, code: ModuleCode): GradeScale {
  return catalog.composition?.parts.find((part) => part.scale?.modules.includes(code))?.scale?.grades ?? catalog.grades;
}

/**
 * The Zielnote where it lies on the degree's scale, from the best grade to the pass limit; none outside that range, as one typed
 * while the student studied a programme on the other scale (a Nebenfach Rechtswissenschaft on its own, then a degree in German
 * grades). The Zielnote carries no scale: only 4 lies on both, "pass" on both, and 4 Punkte convert to 4,0.
 */
export function targetOn(scale: GradeScale, target: number | undefined): number | undefined {
  if (target === undefined) return undefined;
  const [low, high] = [bestGrade(scale), passLimit(scale)].sort((a, b) => a - b) as [number, number];
  return target >= low - EPSILON && target <= high + EPSILON ? target : undefined;
}

/**
 * The Zielnote as a German grade, for what reads one (the Lernplan's share by target grade): `targetOn`, then `asGrade`, so a
 * Zielnote of 14 Punkte counts as 1,0 and one typed on the other scale as none.
 */
export function targetAsGrade(scale: GradeScale, target: number | undefined): number | null {
  const aim = targetOn(scale, target);
  return aim === undefined ? null : asGrade(scale, aim);
}
