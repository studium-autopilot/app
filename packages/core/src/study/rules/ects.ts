/** ECTS towards the degree, per block, from courses the student enters, additional modules and the Orientierungsprüfung. */
import type { ModuleCode } from "../../moduleCode";
import { addDays, type IsoDate } from "../../time/isoDate";
import { isDone, stateOf, type ModuleState } from "../plan/status";
import type { StudyProfile } from "../profile";
import type { SemesterCalendar } from "../semester/calendar";
import { nthStudySemester } from "../semester/studySemesters";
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
  /** End of the deadline's study semester (leave semesters skipped). Semester periods are fixed, so this is never an estimate. */
  deadline: IsoDate;
  /**
   * Repeat exams written in the first four weeks of the next semester still count to the semester before (BRPO § 26 (6)),
   * which matters for a Nachholtermin right after the deadline.
   */
  resitGraceUntil: IsoDate;
}

export interface BlockEcts {
  block: BlockId;
  /** Done modules and counted courses in this block. */
  earned: number;
  min: number;
  max: number;
}

export interface EctsSummary {
  /** Towards the total: done modules plus counted courses. */
  earned: number;
  total: number;
  blocks: readonly BlockEcts[];
  /** Per `own` block: what passed courses add, capped by the block, and nothing once the block's module is done. */
  courses: readonly { block: BlockId; passed: number; counted: number; max: number }[];
  additional: number;
  /** Null where the ordinance sets no limit. */
  additionalMax: number | null;
  /** In a degree made of parts: every part's met, the earliest deadline, and its ECTS and modules together (`parts` has each). */
  orientation: OrientationStatus | null;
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

const sum = (values: readonly number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;

export function ectsSummary(data: EctsData, today: IsoDate): EctsSummary {
  const { catalog, modules: states, profile } = data;
  const rules = trackRules(catalog, profile.track);
  const done = catalog.modules.filter((module) => {
    const state = stateOf(states, module.code);
    return state !== undefined && isDone(state.status);
  });
  const counted = done.filter((module) => module.countsTowardDegree && stateOf(states, module.code)?.additional !== true);
  const perBlock = new Map<BlockId, number[]>(rules.blocks.map((block) => [block.id, []]));
  // Only what a block of the track takes counts toward the total, as the blocks show it.
  const placed: number[] = [];
  for (const module of counted) {
    const assigned = assignment(catalog, module, stateOf(states, module.code), profile.track);
    const block = assigned ? perBlock.get(assigned.block.id) : undefined;
    block?.push(module.ects);
    if (block) placed.push(module.ects);
  }

  const ownBlocks = rules.blocks.filter((block) => block.pool.kind === "own");
  const courses = ownBlocks.map((block) => {
    const standIn = block.pool.kind === "own" ? block.pool.module : undefined;
    const replaced = standIn !== undefined && counted.some((module) => module.code === standIn);
    const passed = sum(data.courses.filter((c) => c.passed && (c.block ?? ownBlocks[0]?.id) === block.id).map((c) => c.ects));
    const counts = replaced ? 0 : Math.min(block.ects.max, passed);
    perBlock.get(block.id)?.push(counts);
    return { block: block.id, passed, counted: counts, max: block.ects.max };
  });

  const last = rules.maxStudySemesters;
  const codes = counted.map((m) => m.code);
  const blocks = rules.blocks.map((block) => ({ block: block.id, earned: sum(perBlock.get(block.id) ?? []), min: block.ects.min, max: block.ects.max }));
  const parts = rules.parts?.map((part): PartEcts => ({
    earned: sum(blocks.filter((b) => part.blocks.includes(b.block)).map((b) => b.earned)),
    total: part.totalEcts,
    orientation: part.orientation ? orientation(data, codes, part.orientation, today) : null,
  }));
  return {
    earned: sum([...placed, ...courses.map((c) => c.counted)]),
    total: rules.totalEcts,
    blocks,
    courses,
    additional: sum(done.filter((module) => !counted.includes(module)).map((module) => module.ects)),
    additionalMax: rules.additionalMaxEcts,
    orientation: parts ? together(parts.flatMap((p) => p.orientation ?? [])) : rules.orientation ? orientation(data, codes, rules.orientation, today) : null,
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
  const earliest = parts.reduce((a, b) => (b.deadline < a.deadline ? b : a));
  return {
    kind: parts.every((p) => p.kind === "orientationExam") ? "orientationExam" : "moduleDeadline",
    ects: sum(parts.map((p) => p.ects)),
    required: sum(parts.map((p) => p.required)),
    passed: [...new Set(parts.flatMap((p) => p.passed))],
    met: parts.every((p) => p.met),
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
  const ectsOf = (codes: readonly ModuleCode[]) => sum(codes.map((code) => data.catalog.modules.find((m) => m.code === code)?.ects ?? 0));
  // What a group still lacks can't come from another group, so it stays open in the total too.
  const shortfall = sum((rule.groups ?? []).map((group) => Math.max(0, group.requiredEcts - ectsOf(passed.filter((code) => group.modules.includes(code))))));
  const ects = Math.min(ectsOf(passed), rule.requiredEcts - shortfall);
  const semester = nthStudySemester(data.profile, data.calendar, today, rule.deadlineStudySemester);
  return {
    kind: orientationKind(rule),
    ects,
    required: rule.requiredEcts,
    passed,
    met: ects >= rule.requiredEcts,
    deadline: semester.end,
    resitGraceUntil: addDays(semester.end, 28),
  };
}
