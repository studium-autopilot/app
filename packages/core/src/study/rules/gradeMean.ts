/**
 * The mean of one group of the Gesamtnote: weighted by ECTS, or the plain one where every exam counts the same
 * (`GradeRuleGroup.exams`, Katholische Theologie), and the cut it may get before it is weighed.
 */
import { truncateDecimals } from "../plan/gradeInput";
import { isDone, stateOf, type ModuleState } from "../plan/status";
import { assignment, trackRules } from "./track";
import type { Block, BlockId, GradeRuleGroup, ProgrammeCatalog, TrackChoice } from "./types";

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

export function groupMean(group: GradeRuleGroup, entries: readonly GradeEntry[], exams: number): GroupMean {
  const sumOf = (of: (e: GradeEntry) => number) => entries.reduce((total, e) => total + of(e), 0);
  const ects = sumOf((e) => e.ects);
  const counts = (e: GradeEntry) => (group.exams === undefined ? e.ects : e.share);
  return {
    weight: group.weight,
    ects,
    mean: ects === 0 ? null : sumOf((e) => counts(e) * e.grade) / sumOf(counts),
    ...(group.exams === undefined ? {} : { exams: { graded: sumOf((e) => e.share), total: exams } }),
  };
}

/** The mean as it goes into the sum: cut where the group says so. */
export function weighedMean(group: GradeRuleGroup | undefined, { mean }: GroupMean): number | null {
  return mean === null || group?.decimals === undefined ? mean : truncateDecimals(mean, group.decimals);
}

/**
 * Per group of `exams`, how many exams carry a grade at the end: of each block those passed, with the share that counts, and the
 * places still open. An elective without an exam, or a module recognised without its grade, takes its place and brings none;
 * where more is planned than there are places, the exams fill them first, so the outlook never leaves one out.
 */
export function examTotals(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  choice: TrackChoice,
  share: (block: BlockId) => number,
): number[] {
  const { blocks, grade } = trackRules(catalog, choice);
  const totalOf = ({ id, pool }: Block) => {
    let open =
      pool.kind === "choose" ? (pool.count ?? pool.codes.length) : pool.kind === "modules" ? pool.codes.length : 0;
    let counted = 0;
    const planned = { graded: 0, ungraded: 0 };
    for (const module of catalog.modules) {
      const state = stateOf(states, module.code);
      if (assignment(catalog, module, state, choice)?.block.id !== id) continue;
      const without = !module.graded || (state?.status === "recognised" && state.grade === undefined);
      if (state && isDone(state.status)) {
        open -= share(id);
        if (!without) counted += share(id);
      } else planned[without ? "ungraded" : "graded"] += 1;
    }
    return counted + Math.min(Math.max(0, open), Math.max(planned.graded, open - planned.ungraded));
  };
  return grade.groups.map((group) =>
    group.exams === undefined
      ? 0
      : blocks.reduce((total, block) => total + (group.blocks.includes(block.id) ? totalOf(block) : 0), 0),
  );
}
