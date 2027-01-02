/** ECTS towards the degree, per block, from courses the student enters, additional modules and the Orientierungsprüfung. */
import type { ModuleCode } from "../../moduleCode";
import { addDays, type IsoDate } from "../../time/isoDate";
import { isDone, stateOf, type ModuleState } from "../plan/status";
import type { StudyProfile } from "../profile";
import type { SemesterCalendar } from "../semester/calendar";
import { semesterOfDate } from "../semester/semesterName";
import { nthStudySemester, studySemesterNumber } from "../semester/studySemesters";
import { countedEcts } from "./cap";
import { assignment, orientationKind, trackRules } from "./track";
import type { BlockId, OrientationKind, OrientationRule, ProgrammeCatalog } from "./types";

/** A course the student enters (SQ course, language course, credits from abroad); only passed ones count. */
export interface OwnCourse {
  id: string;
  title: string;
  ects: number;
  passed: boolean;
  /** As the course's certificate gives it; absent for ungraded courses. Counts in the Gesamtnote with the course's block. */
  grade?: number;
  /** The `own` block it counts in; absent: the first one (SQ100's). */
  block?: BlockId;
}

export interface OrientationStatus {
  /** An Orientierungsprüfung, or module deadlines a Besonderer Teil sets (`OrientationKind`); several parts' together: see `together`. */
  kind: OrientationKind;
  /** ECTS from passed orientation modules, capped at `required`, less what a group of the rule still lacks. */
  ects: number;
  required: number;
  passed: readonly ModuleCode[];
  met: boolean;
  /** End of the study semester the ordinance says it should be passed by, before the last one (`dueStudySemester`). */
  due?: IsoDate;
  /** End of the deadline's study semester (leave semesters skipped). Semester periods are fixed, so this is never an estimate. */
  deadline: IsoDate;
  /** A part was failed in a semester the app doesn't know: `deadline` is the outer limit, never the student's certain last day. */
  assumed?: true;
  /** With `assumed`, while it lies ahead: the last day if the part was failed in the study semester before the current one. */
  earlier?: IsoDate;
  /**
   * Repeat exams written in the first four weeks of the next semester still count to the semester before (BRPO § 26 (6)),
   * which matters for a Nachholtermin right after the deadline.
   */
  resitGraceUntil: IsoDate;
}

export interface BlockEcts {
  block: BlockId;
  /** What counts of the done modules and courses in this block: at most its maximum (`rules/cap.ts`). */
  earned: number;
  /** Done modules and counted courses in this block, more than `earned` where the student passed more than it takes. */
  done: number;
  min: number;
  max: number;
}

/** A sum across blocks the student passed more in than it takes (IE: Schwerpunkte plus International Profile above 87). */
export interface SumSurplus {
  blocks: readonly BlockId[];
  /** The blocks' ECTS together, each block at most its own maximum. */
  done: number;
  max: number;
}

export interface EctsSummary {
  /** Towards the total: done modules plus counted courses, each block at most its maximum and each sum at most its own. */
  earned: number;
  total: number;
  /** The total reached with every block and sum at its minimum: nothing left to pass for the degree. */
  complete: boolean;
  blocks: readonly BlockEcts[];
  /** Sums across blocks with more than their maximum; the student chooses what counts by marking the rest as Zusatzleistung. */
  sumsOver: readonly SumSurplus[];
  /** Per `own` block: what passed courses add, capped by the block, and nothing once the block's module is done. */
  courses: readonly { block: BlockId; passed: number; counted: number; max: number }[];
  additional: number;
  /** Null where the ordinance sets no limit. */
  additionalMax: number | null;
  /** In a degree made of parts: every part's met, the earliest deadline, and its ECTS and modules together (`parts` has each). */
  orientation: OrientationStatus | null;
  /** Later exams with a deadline of their own (Zwischenprüfung), in the track's order; absent without any. */
  furtherDeadlines?: readonly OrientationStatus[];
  /** The end of the last study semester for all exams; null where the ordinance sets none. */
  finalDeadline: IsoDate | null;
  /** A degree made of parts: each part's ECTS and own Orientierungsprüfung, in `composition.parts`' order. */
  parts?: readonly PartEcts[];
}

export interface PartEcts {
  earned: number;
  total: number;
  orientation: OrientationStatus | null;
}

export interface EctsData {
  catalog: ProgrammeCatalog;
  calendar: SemesterCalendar;
  profile: StudyProfile;
  modules: readonly ModuleState[];
  courses: readonly OwnCourse[];
}

const EPSILON = 1e-9;
const sum = (values: readonly number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;

export function ectsSummary(data: EctsData, today: IsoDate): EctsSummary {
  const { catalog, modules: states, profile } = data;
  const rules = trackRules(catalog, profile.track);
  const done = catalog.modules.filter((module) => {
    const state = stateOf(states, module.code);
    return state !== undefined && isDone(state.status);
  });
  const counted = done.filter(
    (module) => module.countsTowardDegree && stateOf(states, module.code)?.additional !== true,
  );
  const perBlock = new Map<BlockId, number[]>(rules.blocks.map((block) => [block.id, []]));
  // Only what a block of the track takes counts toward the total, as the blocks show it.
  for (const module of counted) {
    const assigned = assignment(catalog, module, stateOf(states, module.code), profile.track);
    if (assigned) perBlock.get(assigned.block.id)?.push(module.ects);
  }

  const ownBlocks = rules.blocks.filter((block) => block.pool.kind === "own");
  const courses = ownBlocks.map((block) => {
    const standIn = block.pool.kind === "own" ? block.pool.module : undefined;
    const replaced = standIn !== undefined && counted.some((module) => module.code === standIn);
    const passed = sum(
      data.courses
        .filter((c) => c.passed && c.ects > 0 && (c.block ?? ownBlocks[0]?.id) === block.id)
        .map((c) => c.ects),
    );
    const counts = replaced ? 0 : Math.min(block.ects.max, passed);
    perBlock.get(block.id)?.push(counts);
    return { block: block.id, passed, counted: counts, max: block.ects.max };
  });

  const last = rules.maxStudySemesters;
  const codes = counted.map((m) => m.code);
  const kept = countedEcts(rules, new Map(rules.blocks.map((block) => [block.id, sum(perBlock.get(block.id) ?? [])])));
  const blocks = rules.blocks.map((block) => {
    const count = kept.blocks.get(block.id);
    return {
      block: block.id,
      earned: sum([count?.capped ?? 0]),
      done: count?.done ?? 0,
      min: block.ects.min,
      max: block.ects.max,
    };
  });
  const countedIn = (ids: readonly BlockId[]) => sum(ids.map((id) => kept.blocks.get(id)?.counted ?? 0));
  const parts = rules.parts?.map((part): PartEcts => ({
    earned: countedIn(part.blocks),
    total: part.totalEcts,
    orientation: part.orientation ? orientation(data, codes, part.orientation, today) : null,
  }));
  const earned = sum([...kept.blocks.values()].map((count) => count.counted));
  const sumsOk = rules.sums.every(
    (rule) => rule.blocks.reduce((total, id) => total + (kept.blocks.get(id)?.counted ?? 0), 0) >= rule.min - EPSILON,
  );
  const missingParts = (catalog.composition?.missing.length ?? 0) > 0;
  return {
    earned,
    total: rules.totalEcts,
    complete:
      !missingParts &&
      earned >= rules.totalEcts - EPSILON &&
      blocks.every((block) => block.earned >= block.min - EPSILON) &&
      sumsOk,
    blocks,
    sumsOver: kept.sums
      .filter((rule) => rule.done > rule.max + EPSILON)
      .map((rule) => ({ ...rule, done: sum([rule.done]) })),
    courses,
    additional: sum(done.filter((module) => !counted.includes(module)).map((module) => module.ects)),
    additionalMax: rules.additionalMaxEcts,
    orientation: parts
      ? together(parts.flatMap((p) => p.orientation ?? []))
      : rules.orientation
        ? orientation(data, codes, rules.orientation, today)
        : null,
    ...(rules.furtherDeadlines
      ? { furtherDeadlines: rules.furtherDeadlines.map((rule) => orientation(data, codes, rule, today)) }
      : {}),
    finalDeadline: last === null ? null : nthStudySemester(profile, data.calendar, today, last).end,
    ...(parts ? { parts } : {}),
  };
}

/**
 * The parts' Orientierungsprüfungen as one: met once every part's is, by the earliest deadline (the safe side); an
 * Orientierungsprüfung only where every part's is one.
 */
function together(parts: readonly OrientationStatus[]): OrientationStatus | null {
  const [first, ...more] = parts;
  if (!first) return null;
  if (more.length === 0) return first;
  const unmet = parts.filter((p) => !p.met);
  const relevant = unmet.length > 0 ? unmet : parts;
  const earliest = relevant.reduce((a, b) => (b.deadline < a.deadline ? b : a));
  return {
    kind: parts.every((p) => p.kind === "orientationExam") ? "orientationExam" : "moduleDeadline",
    ects: sum(parts.map((p) => p.ects)),
    required: sum(parts.map((p) => p.required)),
    passed: [...new Set(parts.flatMap((p) => p.passed))],
    met: unmet.length === 0,
    deadline: earliest.deadline,
    resitGraceUntil: earliest.resitGraceUntil,
  };
}

function orientation(
  data: EctsData,
  counted: readonly ModuleCode[],
  rule: OrientationRule,
  today: IsoDate,
): OrientationStatus {
  const passed = counted.filter((code) => rule.modules.includes(code));
  const ectsOf = (codes: readonly ModuleCode[]) =>
    sum(codes.map((code) => data.catalog.modules.find((m) => m.code === code)?.ects ?? 0));
  // What a group still lacks can't come from another group, so it stays open in the total too.
  const lacking = (group: { modules: readonly ModuleCode[]; requiredEcts: number }) =>
    Math.max(0, group.requiredEcts - ectsOf(passed.filter((code) => group.modules.includes(code))));
  const shortfall = sum((rule.groups ?? []).map(lacking));
  const settled = (rule.groups ?? []).filter((group) => lacking(group) === 0).flatMap((group) => group.modules);
  const ects = Math.min(ectsOf(passed), rule.requiredEcts - shortfall);
  const endOf = (n: number) => nthStudySemester(data.profile, data.calendar, today, n).end;
  const met = ects >= rule.requiredEcts;
  const last: ReturnType<typeof lastSemester> = met
    ? { n: rule.deadlineStudySemester, assumed: false }
    : lastSemester(data, { ...rule, modules: rule.modules.filter((code) => !settled.includes(code)) }, today);
  const deadline = endOf(last.n);
  const earlier = last.earlier === undefined ? undefined : endOf(last.earlier);
  return {
    kind: orientationKind(rule),
    ects,
    required: rule.requiredEcts,
    passed,
    met,
    ...(rule.dueStudySemester !== undefined ? { due: endOf(rule.dueStudySemester) } : {}),
    deadline,
    ...(last.assumed ? { assumed: true as const } : {}),
    ...(earlier !== undefined && earlier >= today ? { earlier } : {}),
    resitGraceUntil: addDays(deadline, 28),
  };
}

/**
 * The last study semester for what is still missing: the rule's, or an earlier one where a failed part has to be repeated soon
 * (`repeatWithinSemesters`); a part of a group that has enough needs no repeat. The app knows no semester of a failure (a
 * module's own may be its repeat's), only that it had begun: sure in the first study semester. Later the day is the outer limit,
 * for a part failed in the current one (`assumed`), and `earlier` the last semester for a part failed in the one before.
 */
function lastSemester(
  { modules, profile }: EctsData,
  rule: OrientationRule,
  today: IsoDate,
): { n: number; assumed: boolean; earlier?: number } {
  const within = rule.repeatWithinSemesters;
  const failed = rule.modules.some((code) => {
    const state = stateOf(modules, code);
    return state && !isDone(state.status) && (state.status === "failed" || (state.attempt ?? 1) > 1);
  });
  if (within === undefined || !failed) return { n: rule.deadlineStudySemester, assumed: false };
  // A leave semester has the number of the one before, whose exams are the last a part can have been failed in.
  const begun = Math.max(1, studySemesterNumber(profile, today, semesterOfDate(today)) ?? 1);
  const n = Math.min(rule.deadlineStudySemester, begun + within);
  if (begun === 1) return { n, assumed: false };
  return { n, assumed: true, ...(begun - 1 + within < n ? { earlier: begun - 1 + within } : {}) };
}
