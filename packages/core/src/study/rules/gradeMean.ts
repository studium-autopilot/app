/**
 * The mean of one group of the Gesamtnote: weighted by ECTS, or the plain one where every exam counts the same
 * (`GradeRuleGroup.exams`, Katholische Theologie), and the cut it may get before it is weighed.
 */
import { truncateDecimals } from "../plan/gradeInput";
import { stateOf, type ModuleState } from "../plan/status";
import { assignment, trackRules } from "./track";
import type { GradeRuleGroup, ProgrammeCatalog, TrackChoice } from "./types";

/** A grade in a group: the ECTS it counts with, and the share of its module that counts (`blockShares`). */
export interface GradeEntry {
  ects: number;
  share: number;
  grade: number;
}

export interface GroupMean {
  /** The group's share of the Gesamtnote (with factors: of the ECTS it ends with, times its factor). */
  weight: number;
  ects: number;
  /** ECTS-weighted mean, or the plain one of `exams`; null without graded modules. Uncut, also where the sum takes it cut. */
  mean: number | null;
  /** Where every exam counts the same (`GradeRuleGroup.exams`): how many carry a grade, and how many do at the end. */
  exams?: { graded: number; total: number };
}

export function groupMean(group: GradeRuleGroup, entries: readonly GradeEntry[], ungraded: number): GroupMean {
  const sumOf = (of: (e: GradeEntry) => number) => entries.reduce((total, e) => total + of(e), 0);
  const ects = sumOf((e) => e.ects);
  const counts = (e: GradeEntry) => (group.exams === undefined ? e.ects : e.share);
  return {
    weight: group.weight,
    ects,
    mean: ects === 0 ? null : sumOf((e) => counts(e) * e.grade) / sumOf(counts),
    ...(group.exams === undefined ? {} : { exams: { graded: sumOf((e) => e.share), total: group.exams - ungraded } }),
  };
}

/** The mean as it goes into the sum: cut where the group says so. */
export function weighedMean(group: GradeRuleGroup | undefined, { mean }: GroupMean): number | null {
  return mean === null || group?.decimals === undefined ? mean : truncateDecimals(mean, group.decimals);
}

/** Per group, the modules in the plan that bring it no grade: one without an exam, one recognised without its grade. */
export function ungradedExams(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
): number[] {
  const { groups } = trackRules(catalog, choice).grade;
  const blocks = catalog.modules.flatMap((module) => {
    const state = stateOf(states, module.code);
    const without = !module.graded || (state?.status === "recognised" && state.grade === undefined);
    return (without && assignment(catalog, module, state, choice)?.block.id) || [];
  });
  return groups.map((group) => blocks.filter((id) => group.blocks.includes(id)).length);
}
