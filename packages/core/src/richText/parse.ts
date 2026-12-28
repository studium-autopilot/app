/**
 * Card text → lines of runs and formulas. Besides formulas (`spans.ts`) it knows the emphasis assistants write: `**bold**`,
 * `*italic*` and `` `code` ``. Stars count only close around their words, so "a * b * c" and a footnote star stay as they are. A
 * formula that can't be read (`parseFormula` null) stays in the text as it was typed.
 */
import { clozeSegments } from "../learning/cloze";
import { GAP_CLOSE, GAP_HIDDEN, GAP_OPEN } from "./formulaCursor";
import { parseFormula } from "./parseFormula";
import { formulaSpans } from "./spans";
import type { GapPart, RichLine, RichPart, TextStyleMarks } from "./types";

const PLAIN: TextStyleMarks = { bold: false, italic: false, code: false, gap: null };
const MARKERS = /[\uE000-\uE002]/g;

export function parseRichText(text: string): RichLine[] {
  return parseMarked(text.replace(MARKERS, ""));
}

/**
 * A cloze text for card `active`: its gap marked, or replaced by `hide(hint)` while the answer is hidden. Read as one text, so a
 * gap inside a formula (`$\frac{{{c1::a}}}{b}$`) stays part of that formula.
 */
export function parseClozeText(
  text: string,
  active: number,
  hide: ((hint: string | null) => string) | null,
): RichLine[] {
  const marked = clozeSegments(text.replace(MARKERS, ""), active)
    .map((segment) => {
      if (segment.kind === "text" || !segment.active) return segment.text;
      return hide ? GAP_HIDDEN + hide(segment.hint) + GAP_CLOSE : GAP_OPEN + segment.text + GAP_CLOSE;
    })
    .join("");
  return parseMarked(marked);
}

function parseMarked(text: string): RichLine[] {
  const lines: RichLine[] = [];
  let parts: RichPart[] = [];
  let gap: GapPart = null;
  const endLine = (always: boolean) => {
    if (parts.length || always) lines.push({ kind: "line", parts });
    parts = [];
  };
  const addText = (value: string) => {
    value.split("\n").forEach((line, i) => {
      if (i > 0) endLine(true);
      for (const piece of line.split(/([\uE000-\uE002])/)) {
        if (piece === GAP_OPEN) gap = "answer";
        else if (piece === GAP_HIDDEN) gap = "hidden";
        else if (piece === GAP_CLOSE) gap = null;
        else if (piece) parts.push(...emphasis(piece, gap));
      }
    });
  };
  let last = 0;
  for (const span of formulaSpans(text)) {
    const formula = parseFormula(span.source);
    if (!formula) continue;
    const before = text.slice(last, span.start);
    if (span.display) {
      addText(before.replace(/[ \t]*\n?[ \t]*$/, ""));
      endLine(false);
      lines.push({ kind: "display", formula, source: span.source, gap });
      last = span.end;
      // The line break after it is the formula's own.
      const rest = /^[ \t]*\n/.exec(text.slice(last, last + 200));
      if (rest) last += rest[0].length;
    } else {
      addText(before);
      parts.push({ kind: "formula", formula, source: span.source, gap });
      last = span.end;
    }
  }
  addText(text.slice(last));
  endLine(!lines.length);
  return lines;
}

/** `**bold**`, `*italic*`, `` `code` `` and `\$`; each marker must touch its words on the inside. */
const EMPHASIS =
  /\\\$|`([^`\n]+)`|\*\*(?=\S)([^\n]*?[^\s*])\*\*|(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\p{L}\p{N}*])/gu;

function emphasis(text: string, gap: GapPart, marks: TextStyleMarks = PLAIN): RichPart[] {
  const out: RichPart[] = [];
  const add = (value: string, own: Partial<TextStyleMarks> = {}) => {
    if (value) out.push({ kind: "text", text: value, ...marks, gap, ...own });
  };
  let last = 0;
  for (const match of text.matchAll(EMPHASIS)) {
    add(text.slice(last, match.index));
    last = match.index + match[0].length;
    const [whole, code, bold, italic] = match;
    if (whole === "\\$") add("$");
    else if (code !== undefined) add(code, { code: true });
    else if (bold !== undefined) out.push(...emphasis(bold, gap, { ...marks, bold: true }));
    else if (italic !== undefined) add(italic, { italic: true });
  }
  add(text.slice(last));
  return out;
}
