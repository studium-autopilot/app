/** What a list shows of a mail's text under its subject. */
import { MAIL_LIMITS } from "../config";
import { cutText } from "./plainBlocks";
import { spansText } from "./spans";
import type { MailBlock } from "./types";

/** The line that names what the quote under it is ("Am Montag schrieb Anna:"), also wrapped by the program that wrote it. */
const QUOTE_INTRO = /(?:^|\n)(?:Am|On)\s[^]{0,200}?\b(?:schrieb|wrote)\b[^]{0,120}:\s*$/;

/** The first words of a text on one line, without what it quotes and the line that leads to it. */
export function firstWords(blocks: readonly MailBlock[]): string {
  const words = blocks
    .flatMap((block, i) => {
      if (block.kind === "quote" || block.kind === "rule") return [];
      // With nothing under it, the quote lies beyond what was read.
      const leads = (blocks[i + 1]?.kind ?? "quote") === "quote";
      return [leads ? spansText(block.spans).replace(QUOTE_INTRO, "") : spansText(block.spans)];
    })
    .join(" ")
    // A character cut in half at the end of what was read.
    .replace(/\uFFFD+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return cutText(words, MAIL_LIMITS.previewChars).text;
}
