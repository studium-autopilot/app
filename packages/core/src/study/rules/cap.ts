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

const EPSILON = 1e-9;

/**
 * Scales an overflowing sum down to `sum.max` while keeping each block at or above its floor (`Math.min(done, block.ects.min)`)
 * and every nested/overlapping sum at or above its own floor (`Math.min(current, other.min)`). Excess above those floors is
 * scaled evenly; blocks in a constraint sum that hits its floor freeze so the remaining excess absorbs the rest.
 */
function scaleSum(
  rules: TrackRules,
  sum: TrackRules["sums"][number],
  counted: Map<BlockId, number>,
  blockFloor: ReadonlyMap<BlockId, number>,
): void {
  const sumOf = (ids: readonly BlockId[]) => ids.reduce((total, id) => total + (counted.get(id) ?? 0), 0);
  const inSum = new Set(sum.blocks);
  const constraints = rules.sums
    .filter((other) => other !== sum && other.min > 0 && other.blocks.some((id) => inSum.has(id)))
    .map((other) => ({ blocks: other.blocks, floor: Math.min(sumOf(other.blocks), other.min) }));
  const unfrozen = new Set(sum.blocks);
  while (unfrozen.size > 0) {
    const total = sumOf(sum.blocks);
    if (total <= sum.max + EPSILON) return;
    for (const c of constraints) {
      if (sumOf(c.blocks) <= c.floor + EPSILON) for (const id of c.blocks) unfrozen.delete(id);
    }
    const excess = new Map<BlockId, number>();
    let avail = 0;
    for (const id of unfrozen) {
      const value = Math.max(0, (counted.get(id) ?? 0) - (blockFloor.get(id) ?? 0));
      excess.set(id, value);
      avail += value;
    }
    if (avail <= EPSILON) break;
    const needed = Math.min(1, (total - sum.max) / avail);
    let ratio = needed;
    const hits: BlockId[][] = [];
    for (const c of constraints) {
      let drop = 0;
      for (const id of c.blocks) if (unfrozen.has(id)) drop += excess.get(id) ?? 0;
      if (drop <= EPSILON) continue;
      const limit = Math.max(0, sumOf(c.blocks) - c.floor) / drop;
      if (limit < ratio - EPSILON) {
        ratio = limit;
        hits.length = 0;
        hits.push([...c.blocks]);
      } else if (Math.abs(limit - ratio) <= EPSILON) {
        hits.push([...c.blocks]);
      }
    }
    for (const id of unfrozen) counted.set(id, (counted.get(id) ?? 0) - ratio * (excess.get(id) ?? 0));
    if (sumOf(sum.blocks) <= sum.max + EPSILON) return;
    if (ratio >= needed - EPSILON) break;
    for (const blocks of hits) for (const id of blocks) unfrozen.delete(id);
  }
  const remaining = sumOf(sum.blocks);
  if (remaining > sum.max + EPSILON) {
    for (const id of sum.blocks) counted.set(id, ((counted.get(id) ?? 0) * sum.max) / remaining);
  }
}

/**
 * Each block's done ECTS capped at its maximum, then each sum over its maximum scaled down across its blocks' excess above
 * their floors (and any nested sums' minimums), smaller sums first so a sum nested in a larger one is kept before the larger
 * one is. Each sum's `done` is read right before it is capped, so an outer sum that fits once an inner sum is capped stays out
 * of `sumsOver`.
 */
export function countedEcts(rules: TrackRules, done: ReadonlyMap<BlockId, number>): CountedEcts {
  const capped = new Map(
    rules.blocks.map((block) => [block.id, Math.min(block.ects.max, Math.max(0, done.get(block.id) ?? 0))]),
  );
  const counted = new Map(capped);
  const blockFloor = new Map(
    rules.blocks.map((block) => [block.id, Math.min(capped.get(block.id) ?? 0, block.ects.min)]),
  );
  const sums: CountedSum[] = new Array(rules.sums.length);
  const ordered = rules.sums
    .map((sum, index) => ({ sum, index }))
    .sort((a, b) => a.sum.blocks.length - b.sum.blocks.length);
  for (const { sum, index } of ordered) {
    const total = sum.blocks.reduce((value, id) => value + (counted.get(id) ?? 0), 0);
    sums[index] = { blocks: sum.blocks, done: total, max: sum.max };
    if (total > sum.max + EPSILON) scaleSum(rules, sum, counted, blockFloor);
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
