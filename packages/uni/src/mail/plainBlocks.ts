/**
 * A plain-text body as blocks: paragraphs at blank lines, "> " lines as quotes with their depth, links in the text. Line breaks
 * inside a paragraph stay ("\n"), except the soft breaks of format=flowed (RFC 3676), which are joined. A signature ("-- ")
 * stays text. Bounded: at most `maxChars` characters and `maxBlocks` blocks are read; the rest is cut and reported.
 */
import { nfc, stripInvisible } from "@studium-autopilot/core";
import { linkify } from "./spans";
import type { MailBlock } from "./types";

export interface BodyLimits {
  maxChars: number;
  maxBlocks: number;
}

export interface BodyText {
  blocks: MailBlock[];
  /** The body as plain text, quotes as "> " lines, for quoting it in a reply. */
  text: string;
  truncated: boolean;
}

export interface Flowed {
  flowed: boolean;
  delSp: boolean;
}

interface Line {
  depth: number;
  content: string;
}

const QUOTE = /^(?:> ?)+/;
const SIGNATURE = "-- ";

/** Cuts at `max` characters without leaving half a surrogate pair. */
export function cutText(text: string, max: number): { text: string; cut: boolean } {
  if (text.length <= max) return { text, cut: false };
  const end = /[\uD800-\uDBFF]/.test(text.charAt(max - 1)) ? max - 1 : max;
  return { text: text.slice(0, end), cut: true };
}

function readLines(text: string, flowed: Flowed): Line[] {
  const lines: Line[] = [];
  for (const raw of text.split("\n")) {
    const prefix = QUOTE.exec(raw)?.[0] ?? "";
    const depth = (prefix.match(/>/g) ?? []).length;
    let content = raw.slice(prefix.length);
    if (flowed.flowed && depth === 0 && content.startsWith(" ")) content = content.slice(1); // space-stuffing
    const previous = lines[lines.length - 1];
    const soft =
      flowed.flowed &&
      previous &&
      previous.depth === depth &&
      previous.content.endsWith(" ") &&
      previous.content !== SIGNATURE;
    if (previous && soft)
      previous.content = (flowed.delSp ? previous.content.slice(0, -1) : previous.content) + content;
    else lines.push({ depth, content });
  }
  return lines.map((line) => ({
    depth: line.depth,
    content: line.content === SIGNATURE ? line.content : line.content.trimEnd(),
  }));
}

export function plainToBlocks(input: string, flowed: Flowed, limits: BodyLimits): BodyText {
  const cut = cutText(input, limits.maxChars);
  const lines = readLines(nfc(stripInvisible(cut.text.replace(/\r\n?/g, "\n"))), flowed);
  const blocks: MailBlock[] = [];
  let truncated = cut.cut;
  let paragraph: string[] = [];
  let depth = 0;
  const flush = (): void => {
    const text = paragraph.join("\n").replace(/^\n+|\n+$/g, "");
    paragraph = [];
    if (!text.trim()) return;
    if (blocks.length >= limits.maxBlocks) {
      truncated = true;
      return;
    }
    const spans = linkify(text);
    blocks.push(depth > 0 ? { kind: "quote", spans, depth } : { kind: "paragraph", spans });
  };
  for (const line of lines) {
    if (line.depth !== depth || !line.content.trim()) flush();
    depth = line.depth;
    if (line.content.trim()) paragraph.push(line.content);
  }
  flush();
  const text = lines
    .map((line) => (line.depth > 0 ? `${">".repeat(line.depth)} ${line.content}`.trimEnd() : line.content))
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
  return { blocks, text, truncated };
}
