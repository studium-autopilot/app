/**
 * The Gesamtnote as the regulations define it: ECTS-weighted means per group of blocks, combined with the groups' weights (EcoBA:
 * Schwerpunkte and thesis 66 %, the rest 34 %; a Master: one group, the plain average). While only some groups have grades, the
 * weights of those groups are scaled up, so the grade is the provisional mean of what is there. Where the weights are factors on
 * ECTS (`weighting: "factor"`: a thesis counting twice, modules at half weight), the grade is one mean over every graded ECTS times
 * its group's factor, and each group's `weight` reported is the share its ECTS will carry at the end. The result keeps the scale's
 * decimals and cuts the rest, never rounding: BRPO 2021 § 19 Abs. 3 Satz 3, "alle weiteren Stellen werden ohne Rundung
 * gestrichen", for the Gesamtnote with § 35 Abs. 2 (Philip, 12.11.). Also the Zielnote outlook: the mean the grades still to
 * come need.
 */
import type { ModuleCode } from "../../moduleCode";
import { isValidGrade, truncateDecimals } from "../plan/gradeInput";
import { isDone, stateOf, type ModuleState } from "../plan/status";
import { countedEcts } from "./cap";
import type { OwnCourse } from "./ects";
import { partsGrade, type PartGrade } from "./gradeParts";
import { assignment, inPlan, trackRules } from "./track";
import type { BlockId, ProgrammeCatalog, TrackChoice } from "./types";

export interface GroupMean {
  /** The group's share of the Gesamtnote (with factors: of the ECTS it ends with, times its factor). */
  weight: number;
  ects: number;
  /** ECTS-weighted mean, null without graded modules. */
  mean: number | null;
}

export interface OverallGrade {
  grade: number | null;
  /** One per group of the track's grade rule, in its order. */
  groups: readonly GroupMean[];
  /** A degree made of parts: each part's Fachnote and share, the thesis's where the frame weighs it on its own. */
  parts?: readonly PartGrade[];
  /** Passed modules whose grade is not a grade step, or any done module with a grade outside the scale. */
  invalid: readonly ModuleCode[];
  /** Passed graded modules without a grade yet. */
  missing: readonly ModuleCode[];
}

const EPSILON = 1e-9;

/**
 * The share each block's grades count with: 1, or less where the student passed more in it (or in a sum of blocks) than it takes
 * and hasn't yet marked the rest as Zusatzleistung (`rules/cap.ts`), so a block never weighs more than it counts.
 */
function blockShares(catalog: ProgrammeCatalog, states: readonly ModuleState[], choice: TrackChoice, courses: readonly OwnCourse[]): Map<BlockId, number> {
  const rules = trackRules(catalog, choice);
  const done = new Map<BlockId, number>();
  const add = (id: BlockId, ects: number) => done.set(id, (done.get(id) ?? 0) + ects);
  for (const module of catalog.modules) {
    const state = stateOf(states, module.code);
    if (!state || !isDone(state.status)) continue;
    const assigned = assignment(catalog, module, state, choice);
    if (assigned) add(assigned.block.id, module.ects);
  }
  for (const course of countedCourses(catalog, states, courses, choice)) add(course.block, course.ects);
  return new Map([...countedEcts(rules, done).blocks].map(([id, block]) => [id, block.share]));
}

/**
 * Passed courses with ECTS in their `own` block, unless the block's module (SQ100) stands for them, each with the ECTS that count:
 * a block counts at most its maximum (as `ectsSummary` does), so a course past it counts only with what is left of it.
 */
function countedCourses(catalog: ProgrammeCatalog, states: readonly ModuleState[], courses: readonly OwnCourse[], choice: TrackChoice) {
  const own = trackRules(catalog, choice).blocks.filter((block) => block.pool.kind === "own");
  const left = new Map(own.map((block) => [block.id, block.ects.max]));
  return courses.flatMap((course) => {
    const block = own.find((b) => b.id === (course.block ?? own[0]?.id));
    if (!block || block.pool.kind !== "own" || !course.passed || !(course.ects > 0)) return [];
    const standIn = block.pool.module;
    if (standIn !== undefined && isDone(stateOf(states, standIn)?.status ?? "open")) return [];
    const ects = Math.min(course.ects, left.get(block.id) ?? 0);
    left.set(block.id, (left.get(block.id) ?? 0) - ects);
    return ects > 0 ? [{ block: block.id, ects, grade: course.grade }] : [];
  });
}

/** The counted courses with a grade. */
function gradedCourses(catalog: ProgrammeCatalog, states: readonly ModuleState[], courses: readonly OwnCourse[], choice: TrackChoice) {
  return countedCourses(catalog, states, courses, choice).flatMap((course) =>
    course.grade === undefined ? [] : [{ block: course.block, ects: course.ects, grade: course.grade }],
  );
}

export function overallGrade(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  courses: readonly OwnCourse[] = [],
): OverallGrade {
  const scale = catalog.grades;
  const rule = trackRules(catalog, choice).grade;
  const entries = rule.groups.map(() => [] as { ects: number; grade: number }[]);
  const invalid: ModuleCode[] = [];
  const missing: ModuleCode[] = [];
  const shares = blockShares(catalog, states, choice, courses);
  const share = (block: BlockId) => shares.get(block) ?? 1;
  for (const module of catalog.modules) {
    const state = stateOf(states, module.code);
    if (!state || !isDone(state.status) || !module.graded) continue;
    const block = assignment(catalog, module, state, choice)?.block.id;
    const group = block === undefined ? -1 : rule.groups.findIndex((g) => g.blocks.includes(block));
    if (block === undefined || group < 0) continue;
    if (state.grade === undefined) {
      if (state.status === "passed") missing.push(module.code);
      continue;
    }
    // A recognised grade is converted from another scale and need not be one of the steps.
    const onScale = state.status === "recognised" ? state.grade >= 1 : isValidGrade(state.grade, scale.steps);
    if (!onScale || state.grade > scale.passedUpTo) {
      invalid.push(module.code);
      continue;
    }
    entries[group]?.push({ ects: module.ects * share(block), grade: state.grade });
  }
  for (const course of gradedCourses(catalog, states, courses, choice)) {
    const group = rule.groups.findIndex((g) => g.blocks.includes(course.block));
    if (group >= 0 && course.grade >= 1 && course.grade <= scale.passedUpTo) entries[group]?.push({ ects: course.ects * share(course.block), grade: course.grade });
  }
  const means = rule.groups.map((group, index) => {
    const list = entries[index] ?? [];
    const ects = list.reduce((total, e) => total + e.ects, 0);
    return { weight: group.weight, ects, mean: ects === 0 ? null : list.reduce((total, e) => total + e.ects * e.grade, 0) / ects };
  });
  if (rule.parts) {
    const totals = groupTotals(catalog, states, choice, courses);
    const combined = partsGrade(rule.parts, means.map((m, index) => ({ ...m, total: totals[index] ?? 0 })));
    const groups = means.map((m, index) => ({ ...m, weight: combined.groupWeights[index] ?? 0 }));
    return { grade: combined.raw === null ? null : truncateDecimals(combined.raw, scale.decimals), groups, parts: combined.parts, invalid, missing };
  }
  const factors = rule.weighting === "factor" ? factorShares(rule.groups, groupTotals(catalog, states, choice, courses)) : null;
  const groups = means.map((m, index): GroupMean => ({ ...m, weight: factors?.[index] ?? m.weight }));
  // Factors weigh the ECTS graded so far; shares weigh the groups that have grades.
  const weightOf = (g: GroupMean, index: number) => (factors ? (rule.groups[index]?.weight ?? 0) * g.ects : g.weight);
  let weight = 0;
  let sum = 0;
  groups.forEach((g, index) => {
    if (g.mean === null) return;
    weight += weightOf(g, index);
    sum += weightOf(g, index) * g.mean;
  });
  const raw = weight > 0 ? sum / weight : null;
  return { grade: raw === null ? null : truncateDecimals(raw, scale.decimals), groups, invalid, missing };
}

/** Each factor group's share of the final grade: its ECTS at the end times its factor; the factors alone while no ECTS are known. */
function factorShares(groups: readonly { weight: number }[], totals: readonly number[]): number[] {
  const weighed = groups.map((group, index) => group.weight * (totals[index] ?? 0));
  const all = weighed.reduce((total, w) => total + w, 0);
  if (all > 0) return weighed.map((w) => w / all);
  const factors = groups.reduce((total, group) => total + group.weight, 0);
  return groups.map((group) => group.weight / factors);
}

export type TargetOutlook =
  | { kind: "none" }
  | { kind: "needs"; average: number }
  | { kind: "safe" }
  | { kind: "unreachable" }
  | { kind: "done"; reached: boolean };

/**
 * The ECTS each group ends with: per block, what the plan puts in it within its range, of which the ECTS that will never carry a
 * grade (ungraded, or recognised as "bestanden") are only those the block's graded modules and its open room can't fill, so a
 * block over its cap keeps its graded ECTS; less the counted courses without a grade; never below 0.
 */
function groupTotals(catalog: ProgrammeCatalog, states: readonly ModuleState[], choice: TrackChoice, courses: readonly OwnCourse[]): number[] {
  const rules = trackRules(catalog, choice);
  const planned = new Map<string, number>();
  const ungraded = new Map<string, number>();
  const add = (map: Map<string, number>, id: string, ects: number) => map.set(id, (map.get(id) ?? 0) + ects);
  for (const module of catalog.modules) {
    const state = stateOf(states, module.code);
    const assigned = assignment(catalog, module, state, choice)?.block;
    if (!assigned) continue;
    const listed = inPlan(catalog, module, state, choice);
    if (listed) add(planned, assigned.id, module.ects);
    const done = state !== undefined && isDone(state.status);
    // An ungraded module in the plan, done or not (an `own` block's module only once done: the courses standing in for it may
    // carry grades), and a module recognised without a grade.
    const neverGraded = !module.graded || (state?.status === "recognised" && state.grade === undefined);
    if (!neverGraded || (!done && (!listed || assigned.pool.kind === "own"))) continue;
    if (listed || done) add(ungraded, assigned.id, module.ects);
  }
  // Each block holds what the plan puts in it within its range, and blocks under a sum at most the sum's maximum.
  const held = countedEcts(rules, new Map(rules.blocks.map((block) => [block.id, Math.max(block.ects.min, planned.get(block.id) ?? 0)]))).blocks;
  const totals = rules.grade.groups.map((group) =>
    group.blocks.reduce((total, id) => {
      const holds = held.get(id)?.counted;
      if (holds === undefined) return total;
      const inBlock = planned.get(id) ?? 0;
      const room = Math.max(0, holds - inBlock);
      return total + Math.min(holds, inBlock - (ungraded.get(id) ?? 0) + room);
    }, 0),
  );
  for (const course of countedCourses(catalog, states, courses, choice)) {
    if (course.grade !== undefined) continue;
    const group = rules.grade.groups.findIndex((g) => g.blocks.includes(course.block));
    if (group >= 0 && totals[group] !== undefined) totals[group] -= course.ects;
  }
  return totals.map((total) => Math.max(0, total));
}

export interface GradeGroup extends GroupMean {
  blocks: readonly BlockId[];
  /** ECTS the group ends with (`groupTotals`); `ects` of them carry a grade so far. */
  total: number;
}

/** The groups of the Gesamtnote with their blocks, mean, graded ECTS and the ECTS they end with: how much of each is still open. */
export function gradeGroups(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  courses: readonly OwnCourse[] = [],
): GradeGroup[] {
  const rule = trackRules(catalog, choice).grade;
  const totals = groupTotals(catalog, states, choice, courses);
  return overallGrade(catalog, states, choice, courses).groups.map((group, index) => ({
    ...group,
    blocks: rule.groups[index]?.blocks ?? [],
    total: Math.max(totals[index] ?? 0, group.ects),
  }));
}

/**
 * The mean the grades still to come need for the Zielnote. The cuts are ignored, the Gesamtnote's and in a degree made of parts
 * each Fachnote's: it may ask for a better mean than the target needs, or call it unreachable where the cuts would still reach it,
 * but never names a mean that misses it.
 */
export function targetOutlook(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  target: number | undefined,
  courses: readonly OwnCourse[] = [],
): TargetOutlook {
  const grade = overallGrade(catalog, states, choice, courses);
  if (target === undefined || grade.grade === null) return { kind: "none" };
  const totals = groupTotals(catalog, states, choice, courses);
  let fixed = 0;
  let open = 0;
  // The Gesamtnote divides by the weights of the groups that carry grades, as `overallGrade` does; a group that ends with no
  // ECTS (all of it ungraded) carries none, and the others' weights stand for the whole.
  let weight = 0;
  grade.groups.forEach((group, index) => {
    const total = totals[index] ?? 0;
    if (total <= 0) return;
    const graded = Math.min(group.ects, total);
    weight += group.weight;
    fixed += (group.weight * graded * (group.mean ?? 0)) / total;
    open += (group.weight * (total - graded)) / total;
  });
  if (open < EPSILON || weight < EPSILON) return { kind: "done", reached: grade.grade <= target + EPSILON };
  const average = (target * weight - fixed) / open;
  if (average >= catalog.grades.passedUpTo) return { kind: "safe" };
  if (average < Math.min(...catalog.grades.steps)) return { kind: "unreachable" };
  return { kind: "needs", average: truncateDecimals(average, catalog.grades.decimals) };
}
