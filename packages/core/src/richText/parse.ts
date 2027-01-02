/**
 * Card text → lines of runs and formulas. Besides formulas (`spans.ts`) it knows the emphasis assistants write: `**bold**`,
 * `*italic*` and `` `code` ``, also round a formula or a gap. Stars count only close around their words, so "a * b * c" and a
 * footnote star stay as they are. A formula that can't be read (`parseFormula` null) stays in the text as it was typed.
 */
import { clozeSegments } from "../learning/cloze";
import { GAP_CLOSE, GAP_HIDDEN, GAP_OPEN } from "./formulaCursor";
import { parseFormula } from "./parseFormula";
import { formulaSpans } from "./spans";
import type { GapPart, RichLine, RichPart, TextStyleMarks } from "./types";

/** Stands in a line for a formula while its emphasis is read; private use too, after the gap's marks. */
const ATOM = "\uE003";
const MARKERS = /[\uE000-\uE003]/g;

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

type Atom = string | Extract<RichPart, { kind: "formula" }>;

function parseMarked(text: string): RichLine[] {
  const lines: RichLine[] = [];
  let gap: GapPart = null;
  /** The line so far, each formula in it an `ATOM`; a string among `atoms` is one that can't be read, as typed. */
  let line = "";
  let atoms: Atom[] = [];
  const endLine = (always: boolean) => {
    const parts: RichPart[] = [];
    const waiting = atoms.values();
    for (const run of emphasis(line))
      for (const piece of run.text.split(/([\uE000-\uE003])/)) {
        if (piece === GAP_OPEN) gap = "answer";
        else if (piece === GAP_HIDDEN) gap = "hidden";
        else if (piece === GAP_CLOSE) gap = null;
        else if (piece) {
          const part = piece === ATOM ? (waiting.next().value ?? "") : piece;
          parts.push(typeof part === "string" ? { kind: "text", ...run, text: part, gap } : { ...part, gap });
        }
      }
    if (parts.length || always) lines.push({ kind: "line", parts });
    line = "";
    atoms = [];
  };
  const addText = (value: string) => {
    value.split("\n").forEach((piece, i) => {
      if (i > 0) endLine(true);
      line += piece;
    });
  };
  const addAtom = (atom: Atom) => {
    line += ATOM;
    atoms.push(atom);
  };
  let last = 0;
  for (const span of formulaSpans(text)) {
    const formula = parseFormula(span.source);
    const before = text.slice(last, span.start);
    if (!formula) {
      addText(before);
      for (const piece of text.slice(span.start, span.end).split(/([\uE000-\uE002\n])/)) {
        if (/^[\uE000-\uE002\n]?$/.test(piece)) addText(piece);
        else addAtom(piece);
      }
      last = span.end;
      continue;
    }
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
      addAtom({ kind: "formula", formula, source: span.source, gap });
      last = span.end;
    }
  }
  addText(text.slice(last));
  endLine(!lines.length);
  return lines;
}

/**
 * `\$`, `` `code` ``, the start of `**bold**`, and `*italic*`; each marker must touch its words on the inside. A star between two
 * formulas is a sign, as one between two letters is.
 */
const EMPHASIS =
  /\\\$|`([^`\n]+)`|(\*\*)(?=\S)|(?<![\p{L}\p{N}*\uE003])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\p{L}\p{N}*\uE003])/gu;
const BOLD_END = /[^\s*]\*\*/g;

type Run = { text: string } & Omit<TextStyleMarks, "gap">;
const PLAIN: Omit<Run, "text"> = { bold: false, italic: false, code: false };

function emphasis(text: string, marks = PLAIN): Run[] {
  const out: Run[] = [];
  const add = (value: string, own: Partial<Run> = {}) => {
    if (value) out.push({ text: value, ...marks, ...own });
  };
  const marker = new RegExp(EMPHASIS);
  // No bold end after one start means none after a later one either: looked for once, not once per start.
  let boldEnds = true;
  let last = 0;
  for (let match = marker.exec(text); match; match = marker.exec(text)) {
    const [whole, code, bold, italic] = match;
    let end = match.index + whole.length;
    if (bold) {
      BOLD_END.lastIndex = end;
      const close = boldEnds ? BOLD_END.exec(text) : null;
      if (!close) {
        boldEnds = false;
        continue;
      }
      end = BOLD_END.lastIndex;
    }
    add(text.slice(last, match.index));
    if (whole === "\\$") add("$");
    else if (code !== undefined) add(code, { code: true });
    else if (bold) out.push(...emphasis(text.slice(match.index + 2, end - 2), { ...marks, bold: true }));
    else if (italic !== undefined) add(italic, { italic: true });
    last = marker.lastIndex = end;
  }
  add(text.slice(last));
  return out;
}
