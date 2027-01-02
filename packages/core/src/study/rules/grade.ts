/**
 * The Gesamtnote as the regulations define it: ECTS-weighted means per group of blocks, combined with the groups' weights (EcoBA:
 * Schwerpunkte and thesis 66 %, the rest 34 %; a Master: one group, the plain average). While only some groups have grades, the
 * weights of those groups are scaled up, so the grade is the provisional mean of what is there. Where the weights are factors on
 * ECTS (`weighting: "factor"`: a thesis counting twice, modules at half weight), the grade is one mean over every graded ECTS times
 * its group's factor, and each group's `weight` reported is the share its ECTS will carry at the end. The result keeps the scale's
 * decimals and cuts the rest, never rounding: BRPO 2021 § 19 Abs. 3 Satz 3, "alle weiteren Stellen werden ohne Rundung
 * gestrichen", for the Gesamtnote with § 35 Abs. 2 (Philip, 12.11.). Each module's grade is checked on its own scale
 * (`moduleScale`): a Nebenfach in Punkten keeps its points up to its Fachnote, and its degree has no Gesamtnote (`partsGrade`,
 * `mixedScales`). The Zielnote outlook is `targetOutlook`.
 */
import type { ModuleCode } from "../../moduleCode";
import { moduleShortName, unitOf } from "../catalog/lookup";
import { isValidGrade, truncateDecimals } from "../plan/gradeInput";
import { isDone, stateOf, type ModuleState } from "../plan/status";
import { countedEcts } from "./cap";
import type { OwnCourse } from "./ects";
import { partsGrade, type PartGrade } from "./gradeParts";
import { moduleScale, passes, withinScale } from "./gradeScale";
import { assignment, trackRules } from "./track";
import type { BlockId, ProgrammeCatalog, TrackChoice, TrackRules } from "./types";

const EPSILON = 1e-9;

export interface GroupMean {
  /** The group's share of the Gesamtnote (with factors: of the ECTS it ends with, times its factor). */
  weight: number;
  ects: number;
  /** ECTS-weighted mean, null without graded modules. */
  mean: number | null;
  /** One of a Staatsexamen's exams in the group has no grade yet: `mean` is then no grade, only what an outlook counts with. */
  open?: true;
}

export interface OverallGrade {
  grade: number | null;
  /** One per group of the track's grade rule, in its order. */
  groups: readonly GroupMean[];
  /** A degree made of parts: each part's Fachnote and share, the thesis's where the frame weighs it on its own. */
  parts?: readonly PartGrade[];
  /**
   * A degree whose parts grade on different scales (a Nebenfach in Punkten): `grade` is null, since no ordinance sets how a
   * Fachnote in Punkten counts in the Gesamtnote; each part's Fachnote stays on its own scale.
   */
  mixedScales?: true;
  /** The ordinance forms no Gesamtnote at all (a Staatsexamen whose exams each keep their own grade). */
  none?: true;
  /**
   * A Staatsexamen's exams with a grade while another still has none: its ordinance forms the Gesamtnote only from all of them (law:
   * JAPrO § 34, medicine: ÄApprO § 33), so `grade` is null and each stands by its name.
   */
  partial?: readonly { name: string; grade: number }[];
  /** Passed modules whose grade is not a grade step, or any done module with a grade outside the scale. */
  invalid: readonly ModuleCode[];
  /** Passed graded modules without a grade yet. */
  missing: readonly ModuleCode[];
}

/**
 * The share each block's grades count with: 1, or less where the student passed more in it (or in a sum of blocks) than it takes
 * and hasn't yet marked the rest as Zusatzleistung (`rules/cap.ts`), so a block never weighs more than it counts.
 */
function blockShares(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  courses: readonly OwnCourse[],
): Map<BlockId, number> {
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
 * a block counts at most its maximum (as `ectsSummary` does), scaled by equal share when passed courses exceed it.
 */
function countedCourses(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  courses: readonly OwnCourse[],
  choice: TrackChoice,
) {
  const own = trackRules(catalog, choice).blocks.filter((block) => block.pool.kind === "own");
  const eligible = courses.flatMap((course) => {
    const block = own.find((b) => b.id === (course.block ?? own[0]?.id));
    if (!block || block.pool.kind !== "own" || !course.passed || !(course.ects > 0)) return [];
    const standIn = block.pool.module;
    if (standIn !== undefined && isDone(stateOf(states, standIn)?.status ?? "open")) return [];
    return [{ block, ects: course.ects, grade: course.grade }];
  });
  const totals = new Map<BlockId, number>();
  for (const course of eligible) totals.set(course.block.id, (totals.get(course.block.id) ?? 0) + course.ects);
  return eligible.flatMap(({ block, ects, grade }) => {
    const total = totals.get(block.id) ?? 0;
    const share = total > block.ects.max ? block.ects.max / total : 1;
    const counted = ects * share;
    return counted > 0 ? [{ block: block.id, ects: counted, grade }] : [];
  });
}

/** The counted courses with a grade. */
function gradedCourses(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  courses: readonly OwnCourse[],
  choice: TrackChoice,
) {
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
  if (rule.groups.length === 0) return { grade: null, groups: [], none: true, invalid: [], missing: [] };
  const entries = rule.groups.map(() => [] as { ects: number; grade: number }[]);
  const invalid: ModuleCode[] = [];
  const missing: ModuleCode[] = [];
  const stateExam = unitOf(catalog) === "proof";
  const exams: { name: string; grade: number | null; group: number }[] = [];
  const shares = blockShares(catalog, states, choice, courses);
  const share = (block: BlockId) => shares.get(block) ?? 1;
  for (const module of catalog.modules) {
    const state = stateOf(states, module.code);
    if (!module.graded || !(stateExam || (state && isDone(state.status)))) continue;
    const block = assignment(catalog, module, state, choice)?.block.id;
    const group = block === undefined ? -1 : rule.groups.findIndex((g) => g.blocks.includes(block));
    if (block === undefined || group < 0) continue;
    const exam = { name: moduleShortName(catalog, module.code), grade: null as number | null, group };
    exams.push(exam);
    if (!state || !isDone(state.status)) continue;
    if (state.grade === undefined) {
      if (state.status === "passed") missing.push(module.code);
      continue;
    }
    // A recognised grade is converted from another scale and need not be one of the steps.
    const own = moduleScale(catalog, module.code);
    const onScale = state.status === "recognised" ? withinScale(own, state.grade) : isValidGrade(state.grade, own);
    if (!onScale || !passes(own, state.grade)) {
      invalid.push(module.code);
      continue;
    }
    exam.grade = state.grade;
    entries[group]?.push({ ects: module.ects * share(block), grade: state.grade });
  }
  for (const course of gradedCourses(catalog, states, courses, choice)) {
    const group = rule.groups.findIndex((g) => g.blocks.includes(course.block));
    if (group >= 0 && withinScale(scale, course.grade) && passes(scale, course.grade))
      entries[group]?.push({ ects: course.ects * share(course.block), grade: course.grade });
  }
  const means = rule.groups.map((group, index) => {
    const list = entries[index] ?? [];
    const ects = list.reduce((total, e) => total + e.ects, 0);
    return {
      weight: group.weight,
      ects,
      mean: ects === 0 ? null : list.reduce((total, e) => total + e.ects * e.grade, 0) / ects,
    };
  });
  if (rule.parts) {
    const totals = groupTotals(catalog, states, choice, courses);
    const combined = partsGrade(
      rule.parts,
      means.map((m, index) => ({ ...m, total: totals[index] ?? 0 })),
    );
    const groups = means.map((m, index) => ({ ...m, weight: combined.groupWeights[index] ?? 0 }));
    const grade = combined.raw === null ? null : truncateDecimals(combined.raw, scale.decimals);
    const mixed = rule.parts.some((part) => part.scale) ? { mixedScales: true as const } : {};
    return { grade, groups, parts: combined.parts, ...mixed, invalid, missing };
  }
  const factors =
    rule.weighting === "factor" ? factorShares(rule.groups, groupTotals(catalog, states, choice, courses)) : null;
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
  if (raw !== null && stateExam && exams.some((exam) => exam.grade === null)) {
    const partial = exams.flatMap(({ name, grade }) => (grade === null ? [] : [{ name, grade }]));
    const open = new Set(exams.flatMap((exam) => (exam.grade === null ? [exam.group] : [])));
    const marked = groups.map((g, index) => (open.has(index) ? { ...g, open: true as const } : g));
    return { grade: null, groups: marked, partial, invalid, missing };
  }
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

/**
 * Fills any sum still below its `min` (e.g. Wahlpflicht alternatives whose blocks each have `min: 0`) across its blocks up to
 * their `max` and any other sum's `max`, smaller sums first, proportionally to each block's remaining room.
 */
function fillSumMins(rules: TrackRules, held: Map<BlockId, number>): void {
  const maxOf = new Map(rules.blocks.map((block) => [block.id, block.ects.max]));
  const sumOf = (ids: readonly BlockId[]) => ids.reduce((total, id) => total + (held.get(id) ?? 0), 0);
  const ordered = [...rules.sums].sort((a, b) => a.blocks.length - b.blocks.length);
  for (const sum of ordered) {
    const inSum = new Set(sum.blocks);
    const caps = rules.sums.filter((other) => other !== sum && other.blocks.some((id) => inSum.has(id)));
    for (let step = 0; step <= caps.length + sum.blocks.length; step++) {
      const need = sum.min - sumOf(sum.blocks);
      if (need <= EPSILON) break;
      const room = new Map<BlockId, number>();
      let avail = 0;
      for (const id of sum.blocks) {
        let r = Math.max(0, (maxOf.get(id) ?? 0) - (held.get(id) ?? 0));
        for (const c of caps) if (c.blocks.includes(id)) r = Math.min(r, Math.max(0, c.max - sumOf(c.blocks)));
        if (r > EPSILON) {
          room.set(id, r);
          avail += r;
        }
      }
      if (avail <= EPSILON) break;
      let ratio = Math.min(1, need / avail);
      for (const c of caps) {
        let addInCap = 0;
        for (const id of c.blocks) addInCap += room.get(id) ?? 0;
        if (addInCap > EPSILON) ratio = Math.min(ratio, Math.max(0, c.max - sumOf(c.blocks)) / addInCap);
      }
      if (ratio <= EPSILON) break;
      for (const [id, r] of room) held.set(id, (held.get(id) ?? 0) + ratio * r);
    }
  }
}

/**
 * The ECTS each group ends with: per block, what the plan (and entered courses) puts in it within its range and its sums' ranges.
 * Once a block is full from done modules/courses, its graded ECTS match the share `overallGrade` gives them (so a mixed graded +
 * ungraded block past its cap never leaves phantom open ECTS). While room remains beyond done modules, planned ungraded modules
 * only reduce the open room they occupy.
 */
export function groupTotals(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  courses: readonly OwnCourse[],
): number[] {
  const rules = trackRules(catalog, choice);
  const doneTotal = new Map<BlockId, number>();
  const doneUngraded = new Map<BlockId, number>();
  const plannedOnly = new Map<BlockId, number>();
  const plannedOnlyUngraded = new Map<BlockId, number>();
  const add = (map: Map<BlockId, number>, id: BlockId, ects: number) => map.set(id, (map.get(id) ?? 0) + ects);
  for (const module of catalog.modules) {
    const state = stateOf(states, module.code);
    const assigned = assignment(catalog, module, state, choice)?.block;
    if (!assigned) continue;
    const done = state !== undefined && isDone(state.status);
    // An `own` block's stand-in module (SQ100) replaces entered courses only once done; while open, courses fill the block.
    if (assigned.pool.kind === "own" && !done) continue;
    const neverGraded = !module.graded || (state?.status === "recognised" && state.grade === undefined);
    if (done) {
      add(doneTotal, assigned.id, module.ects);
      if (neverGraded) add(doneUngraded, assigned.id, module.ects);
    } else {
      add(plannedOnly, assigned.id, module.ects);
      if (neverGraded) add(plannedOnlyUngraded, assigned.id, module.ects);
    }
  }
  for (const course of countedCourses(catalog, states, courses, choice)) {
    add(doneTotal, course.block, course.ects);
    if (course.grade === undefined) add(doneUngraded, course.block, course.ects);
  }
  const doneKept = countedEcts(rules, doneTotal).blocks;
  const planned = new Map(
    rules.blocks.map((block) => [block.id, (doneTotal.get(block.id) ?? 0) + (plannedOnly.get(block.id) ?? 0)]),
  );
  const held = new Map(
    [
      ...countedEcts(
        rules,
        new Map(rules.blocks.map((block) => [block.id, Math.max(block.ects.min, planned.get(block.id) ?? 0)])),
      ).blocks,
    ].map(([id, block]) => [id, block.counted]),
  );
  fillSumMins(rules, held);
  return rules.grade.groups.map((group) =>
    Math.max(
      0,
      group.blocks.reduce((total, id) => {
        const holds = held.get(id);
        if (holds === undefined) return total;
        const done = doneKept.get(id);
        const doneCounted = done?.counted ?? 0;
        const doneAll = doneTotal.get(id) ?? 0;
        const doneGraded = doneAll - (doneUngraded.get(id) ?? 0);
        if (doneCounted >= holds - EPSILON) return total + (doneAll > 0 ? (doneGraded * holds) / doneAll : 0);
        const committed = doneGraded * (done?.share ?? 1);
        const extra = holds - doneCounted;
        const open = plannedOnly.get(id) ?? 0;
        const openGraded = open - (plannedOnlyUngraded.get(id) ?? 0);
        const room = Math.max(0, extra - open);
        return total + committed + Math.min(extra, openGraded + room);
      }, 0),
    ),
  );
}

export interface GradeGroup extends GroupMean {
  blocks: readonly BlockId[];
  /** ECTS the group ends with (`groupTotals`); `ects` of them carry a grade so far. */
  total: number;
}

/**
 * The groups of the Gesamtnote with their blocks, mean, graded ECTS and the ECTS they end with: how much of each is still open.
 * An unchosen optional group in a multi-group grade (every block has `min === 0` with nothing planned or done, such as an unpicked
 * Wahlpflicht alternative in Nebenfach Rechtswissenschaft) reports `total: 0` so callers don't show a phantom row for it, while
 * `groupTotals` and `targetOutlook` still account for its sum's `min`.
 */
export function gradeGroups(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  courses: readonly OwnCourse[] = [],
): GradeGroup[] {
  const rules = trackRules(catalog, choice);
  const rule = rules.grade;
  const totals = groupTotals(catalog, states, choice, courses);
  const active = new Set<BlockId>(rules.blocks.filter((b) => b.ects.min > 0).map((b) => b.id));
  for (const module of catalog.modules) {
    const state = stateOf(states, module.code);
    const assigned = assignment(catalog, module, state, choice)?.block;
    if (assigned && (assigned.pool.kind !== "own" || (state !== undefined && isDone(state.status))))
      active.add(assigned.id);
  }
  for (const course of countedCourses(catalog, states, courses, choice)) active.add(course.block);
  return overallGrade(catalog, states, choice, courses).groups.map((group, index) => {
    const blocks = rule.groups[index]?.blocks ?? [];
    const chosen = rule.groups.length === 1 || group.ects > 0 || blocks.some((id) => active.has(id));
    return {
      ...group,
      blocks,
      total: chosen ? Math.max(totals[index] ?? 0, group.ects) : 0,
    };
  });
}
