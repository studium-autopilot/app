/**
 * A block, or blocks under a common limit, with more passed than counts toward the degree. The student chooses what counts when
 * closing the account, as the regulations leave it to them (core `rules/cap.ts`); the app takes that choice as the modules they
 * mark as Zusatzleistung, and until then counts each module of the block with the same share.
 */
import type { EctsSummary } from "@studium-autopilot/core";
import { decimal, ects } from "../../ui/text";

/** "18 ECTS bestanden, es zählen höchstens 12 ECTS. …" */
export function surplusNote(done: number, max: number): string {
  return `${decimal(done)} ECTS bestanden, es zählen höchstens ${ects(max)}. Was nicht zählen soll, markierst du als Zusatzleistung.`;
}

/** The notes for sums across blocks past their limit, with the blocks' names ("Profil und Schwerpunkte: …"). */
export function sumSurplusNotes(summary: EctsSummary, nameOf: (block: string) => string): string[] {
  return summary.sumsOver.map((sum) => {
    const names = sum.blocks.map(nameOf);
    const joined =
      names.length > 1 ? `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}` : (names[0] ?? "");
    return `${joined} zusammen: ${surplusNote(sum.done, sum.max)}`;
  });
}
