/**
 * The Zielnote outlook: the mean the grades still to come need. The cuts are ignored, the Gesamtnote's and in a degree made of
 * parts each Fachnote's: it may ask for a better mean than the target needs, or call it unreachable where the cuts would still
 * reach it, but never names a mean that misses it. On the points scale the mean needed is raised to its decimals, not cut, for
 * the same reason.
 *
 * A degree whose parts grade on different scales (a Nebenfach in Punkten, whose Fachnote enters by a table, docs/study-model.md ›
 * Grade scales) has no single mean while parts of both scales have grades to come (`mixed`). Once the Nebenfach is graded, its
 * converted Fachnote is fixed and the other parts' modules get the mean; once only the Nebenfach is open, its modules get the
 * points that reach the German grade it needs.
 */
import type { ModuleState } from "../plan/status";
import { ceilDecimals, truncateDecimals } from "../plan/gradeInput";
import type { OwnCourse } from "./ects";
import { groupTotals, overallGrade, type OverallGrade } from "./grade";
import { asGoodAs, bestGrade, isPoints, passLimit, pointsFor, targetOn } from "./gradeScale";
import { trackRules } from "./track";
import type { GradeScale, ProgrammeCatalog, TrackChoice } from "./types";

export type TargetOutlook =
  | { kind: "none" }
  /** `part`: the mean is on that part's own scale, for its open modules alone; its index in `OverallGrade.parts`. */
  | { kind: "needs"; average: number; part?: number }
  | { kind: "safe" }
  | { kind: "unreachable" }
  | { kind: "mixed" }
  | { kind: "done"; reached: boolean };

const EPSILON = 1e-9;

/** A share of the grade: its weight, the ECTS it ends with, of which `graded` carry grades with `mean`. */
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

function outcome(scale: GradeScale, target: number, slices: readonly Slice[], current: number, part?: number): TargetOutlook {
  const { fixed, open, weight } = sums(slices);
  if (open < EPSILON || weight < EPSILON) return { kind: "done", reached: asGoodAs(scale, current, target) };
  const average = (target * weight - fixed) / open;
  const points = isPoints(scale);
  if (points ? average <= passLimit(scale) : average >= passLimit(scale)) return { kind: "safe" };
  // Floating-point slack: a mean of 18,000…04 is 18.
  if (points ? average > bestGrade(scale) + EPSILON : average < bestGrade(scale) - EPSILON) return { kind: "unreachable" };
  const needed = points ? ceilDecimals(average, scale.decimals) : truncateDecimals(average, scale.decimals);
  return { kind: "needs", average: needed, ...(part !== undefined ? { part } : {}) };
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
  const slices = grade.groups.map((group, index) => ({ weight: group.weight, total: totals[index] ?? 0, graded: group.ects, mean: group.mean ?? 0 }));
  const parts = trackRules(catalog, choice).grade.parts;
  if (!parts) return outcome(catalog.grades, aim, slices, grade.grade);
  return partsOutlook(catalog, grade, grade.grade, slices, parts, aim);
}

/**
 * A part's groups carrying its whole share: its Fachnote averages only the groups that end with ECTS (`partMean`), so one that
 * ends with none (a thesis recognised without a grade) leaves its weight to the part's other groups, not to the other parts.
 */
function ownShare(groups: readonly Slice[], share: number): Slice[] {
  const active = groups.reduce((total, s) => total + (s.total > 0 ? s.weight : 0), 0);
  return active > EPSILON ? groups.map((s) => ({ ...s, weight: (s.weight * share) / active })) : [];
}

/**
 * A degree made of parts: each part's groups weighed with its whole share (`ownShare`), and a part on its own scale
 * (`GradePart.scale`) as the file's comment says.
 */
function partsOutlook(
  catalog: ProgrammeCatalog,
  grade: OverallGrade,
  current: number,
  slices: readonly Slice[],
  parts: NonNullable<ReturnType<typeof trackRules>["grade"]["parts"]>,
  target: number,
): TargetOutlook {
  const isOpen = (groups: readonly number[]) => groups.some((index) => {
    const s = slices[index];
    return s !== undefined && s.total > 0 && s.total - Math.min(s.graded, s.total) > EPSILON;
  });
  const open = parts.filter((part) => isOpen(part.groups));
  const scaled = open.filter((part) => part.scale);
  if (scaled.length > 0 && open.length > 1) return { kind: "mixed" };
  // Every part as the degree weighs it: its groups, or a part on its own scale as one slice of its converted Fachnote.
  const asDegree = (except: (typeof parts)[number] | undefined) =>
    parts.flatMap((part, index): Slice[] => {
      if (part === except) return [];
      if (!part.scale) return ownShare(part.groups.flatMap((g) => (slices[g] ? [slices[g] as Slice] : [])), grade.parts?.[index]?.weight ?? 0);
      const mean = grade.parts?.[index]?.mean;
      const weight = grade.parts?.[index]?.weight ?? 0;
      return mean === null || mean === undefined ? [] : [{ weight, total: 1, graded: 1, mean }];
    });
  const single = scaled[0];
  if (!single?.scale) return outcome(catalog.grades, target, asDegree(undefined), current);
  // Only the part on its own scale is open: the German grade its Fachnote needs, then the points that reach it.
  const index = parts.indexOf(single);
  const share = grade.parts?.[index]?.weight ?? 0;
  if (share < EPSILON) return outcome(catalog.grades, target, asDegree(undefined), current);
  const others = sums(asDegree(single));
  const needed = (target * (others.weight + share) - others.fixed) / share;
  if (needed >= passLimit(catalog.grades)) return { kind: "safe" };
  const scale = single.scale;
  if (!isPoints(scale)) return { kind: "mixed" };
  const points = pointsFor(scale, needed);
  if (points === null) return { kind: "unreachable" };
  const own = single.groups.flatMap((g) => (slices[g] ? [{ ...(slices[g] as Slice), weight: (slices[g] as Slice).weight / share }] : []));
  return outcome(scale, points, own, grade.parts?.[index]?.own ?? 0, index);
}
