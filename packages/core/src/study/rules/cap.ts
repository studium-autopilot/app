/**
 * What the ECTS done in each block count toward the degree when a student has passed more than a block takes. The general parts
 * allow ECTS beyond the programme's (BRPO/MRPO/KRPO 2021 § 2 Abs. 5, 6): they stay on the transcript and out of the grade. Which
 * modules count is the student's choice when the account is closed, keeping every block's and sum's range (Fachbereich
 * Wirtschaftswissenschaft, FAQ Bachelor, "Kann ich mehr ECTS-Credits absolvieren"; Biologie, Merkblatt drittes Studienjahr,
 * Schließungserklärung), and the app's way to make it is marking the others as Zusatzleistung. Until then nothing is picked for
 * the student: a block counts at most its maximum, blocks under a sum at most the sum's maximum, and every module of a block
 * that is over counts with the same share, in ECTS and in the grade.
 */
import type { BlockId, TrackRules } from "./types";

export interface CountedBlock {
  /** ECTS done in the block: passed or recognised modules and counted courses. */
  done: number;
  /** What counts of them by the block's own maximum. */
  capped: number;
  /** What counts once the sums across blocks are kept too; the total adds these. */
  counted: number;
  /** `counted / done`: the share each module of the block counts with, 1 without surplus. */
  share: number;
}

export interface CountedSum {
  blocks: readonly BlockId[];
  /** The blocks' capped ECTS together, before the sum's own maximum. */
  done: number;
  max: number;
}

export interface CountedEcts {
  blocks: ReadonlyMap<BlockId, CountedBlock>;
  sums: readonly CountedSum[];
}

/**
 * Each block's done ECTS capped at its maximum, then each sum over its maximum scaled down evenly across its blocks, smaller
 * sums first so a sum nested in a larger one (Electives inside the Specialization's total) is kept before the larger one is.
 * Scaling only lowers values, so a sum kept earlier stays kept.
 */
export function countedEcts(rules: TrackRules, done: ReadonlyMap<BlockId, number>): CountedEcts {
  const capped = new Map(
    rules.blocks.map((block) => [block.id, Math.min(block.ects.max, Math.max(0, done.get(block.id) ?? 0))]),
  );
  const counted = new Map(capped);
  const sums = rules.sums.map((sum) => ({
    blocks: sum.blocks,
    done: sum.blocks.reduce((total, id) => total + (capped.get(id) ?? 0), 0),
    max: sum.max,
  }));
  for (const sum of [...rules.sums].sort((a, b) => a.blocks.length - b.blocks.length)) {
    const total = sum.blocks.reduce((value, id) => value + (counted.get(id) ?? 0), 0);
    if (total <= sum.max) continue;
    for (const id of sum.blocks) counted.set(id, ((counted.get(id) ?? 0) * sum.max) / total);
  }
  const blocks = new Map(
    rules.blocks.map((block): [BlockId, CountedBlock] => {
      const all = Math.max(0, done.get(block.id) ?? 0);
      const value = counted.get(block.id) ?? 0;
      return [
        block.id,
        { done: all, capped: capped.get(block.id) ?? 0, counted: value, share: all > 0 ? value / all : 1 },
      ];
    }),
  );
  return { blocks, sums };
}
