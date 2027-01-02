/**
 * The Zielnote outlook: the mean the grades still to come need. On German grades the cuts are ignored, the Gesamtnote's, a
 * group's own (`GradeRuleGroup.decimals`) and in a degree made of parts each Fachnote's: a cut only improves the grade, so the
 * outlook may ask for a better mean than the target needs, or call it unreachable where the cuts would still reach it, but
 * never names a mean that misses it. On the points scale a cut lowers the grade, so the target is first raised to the
 * Gesamtnote's decimals (a Zielnote of 10,05 on one decimal needs 10,1) and the mean needed is raised, not cut, to them. A
 * degree whose parts grade on different scales has no Gesamtnote (`OverallGrade.mixedScales`), so none.
 */
import type { ModuleState } from "../plan/status";
import { ceilDecimals, truncateDecimals } from "../plan/gradeInput";
import type { OwnCourse } from "./ects";
import { groupTotals, overallGrade, type OverallGrade } from "./grade";
import { asGoodAs, bestGrade, isPoints, passLimit, targetOn } from "./gradeScale";
import { trackRules } from "./track";
import type { GradeScale, ProgrammeCatalog, TrackChoice } from "./types";

export type TargetOutlook =
  | { kind: "none" }
  | { kind: "needs"; average: number }
  | { kind: "safe" }
  | { kind: "unreachable" }
  | { kind: "done"; reached: boolean };

const EPSILON = 1e-9;

/**
 * A share of the grade: its weight, the ECTS (or exams that count the same) it ends with, of which `graded` carry grades with
 * `mean`.
 */
interface Slice {
  weight: number;
  total: number;
  graded: number;
  mean: number;
}

/**
 * The grade at the end is (fixed + open · m) / weight for a mean m of the open ECTS; a slice that ends with no ECTS (all of it
 * ungraded) carries none, and the others' weights stand for the whole, as `overallGrade` divides by the weights with grades.
 */
function sums(slices: readonly Slice[]) {
  let fixed = 0;
  let open = 0;
  let weight = 0;
  for (const s of slices) {
    if (s.total <= 0) continue;
    const graded = Math.min(s.graded, s.total);
    weight += s.weight;
    fixed += (s.weight * graded * s.mean) / s.total;
    open += (s.weight * (s.total - graded)) / s.total;
  }
  return { fixed, open, weight };
}

function outcome(scale: GradeScale, target: number, slices: readonly Slice[], current: number): TargetOutlook {
  const { fixed, open, weight } = sums(slices);
  if (open < EPSILON || weight < EPSILON) return { kind: "done", reached: asGoodAs(scale, current, target) };
  const points = isPoints(scale);
  // The Gesamtnote is cut to its decimals, which on points can only lower it: the least grade it can end on that reaches the target.
  const aim = points ? ceilDecimals(target, scale.decimals) : target;
  const average = (aim * weight - fixed) / open;
  // Floating-point slack on both ends: a mean of 4,000…01 Punkte is 4, one of 18,000…04 is 18.
  if (asGoodAs(scale, passLimit(scale), average)) return { kind: "safe" };
  const best = bestGrade(scale);
  if (!asGoodAs(scale, best, average)) return { kind: "unreachable" };
  // The rounding's own slack is finer than this one, so a mean just past the best grade is held at it.
  const needed = points
    ? Math.min(ceilDecimals(average, scale.decimals), best)
    : Math.max(truncateDecimals(average, scale.decimals), best);
  return { kind: "needs", average: needed };
}

export function targetOutlook(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  target: number | undefined,
  courses: readonly OwnCourse[] = [],
): TargetOutlook {
  const grade = overallGrade(catalog, states, choice, courses);
  // A Zielnote typed on the other scale (`targetOn`) is none.
  const aim = targetOn(catalog.grades, target);
  if (aim === undefined || grade.grade === null) return { kind: "none" };
  const totals = groupTotals(catalog, states, choice, courses);
  const slices = grade.groups.map((group, index) => ({
    weight: group.weight,
    total: group.exams?.total ?? totals[index] ?? 0,
    graded: group.exams?.graded ?? group.ects,
    mean: group.mean ?? 0,
  }));
  const parts = trackRules(catalog, choice).grade.parts;
  if (!parts) return outcome(catalog.grades, aim, slices, grade.grade);
  return outcome(catalog.grades, aim, partSlices(grade, slices, parts), grade.grade);
}

/**
 * A part's groups carrying its whole share: its Fachnote averages only the groups that end with ECTS (`partMean`), so one that
 * ends with none (a thesis recognised without a grade) leaves its weight to the part's other groups, not to the other parts.
 */
function ownShare(groups: readonly Slice[], share: number): Slice[] {
  const active = groups.reduce((total, s) => total + (s.total > 0 ? s.weight : 0), 0);
  return active > EPSILON ? groups.map((s) => ({ ...s, weight: (s.weight * share) / active })) : [];
}

/** A degree made of parts: each part's groups weighed with its whole share (`ownShare`). */
function partSlices(
  grade: OverallGrade,
  slices: readonly Slice[],
  parts: NonNullable<ReturnType<typeof trackRules>["grade"]["parts"]>,
): Slice[] {
  return parts.flatMap((part, index) =>
    ownShare(
      part.groups.flatMap((g) => (slices[g] ? [slices[g] as Slice] : [])),
      grade.parts?.[index]?.weight ?? 0,
    ),
  );
}
