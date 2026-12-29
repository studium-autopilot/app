/** Which parts of a mail are the older mails it quotes: folded, so an answer reads as an answer and not as the whole history. */
import type { MailBlock } from "@studium-autopilot/uni";

export interface BodyPart {
  quoted: boolean;
  blocks: readonly MailBlock[];
}

/** A quote this short is what the answer is about, not history. */
const SHORT_CHARS = 280;

const chars = (blocks: readonly MailBlock[]): number =>
  blocks.reduce(
    (sum, block) => sum + (block.kind === "rule" ? 0 : block.spans.reduce((all, span) => all + span.text.length, 0)),
    0,
  );

/** The mail's blocks as runs, a long quote as a part of its own; one part where nothing else would be left to read. */
export function bodyParts(blocks: readonly MailBlock[]): BodyPart[] {
  if (blocks.every((block) => block.kind === "quote" || block.kind === "rule")) return [{ quoted: false, blocks }];
  const runs: { quoted: boolean; blocks: MailBlock[] }[] = [];
  for (const block of blocks) {
    const quoted = block.kind === "quote";
    const last = runs.at(-1);
    if (last?.quoted === quoted) last.blocks.push(block);
    else runs.push({ quoted, blocks: [block] });
  }
  const parts: { quoted: boolean; blocks: MailBlock[] }[] = [];
  for (const run of runs) {
    const quoted = run.quoted && chars(run.blocks) > SHORT_CHARS;
    const last = parts.at(-1);
    if (!quoted && last && !last.quoted) last.blocks.push(...run.blocks);
    else parts.push({ quoted, blocks: run.blocks });
  }
  return parts;
}
