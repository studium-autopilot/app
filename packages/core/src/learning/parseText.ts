/**
 * Card text → notes, the format the plugin's decks use, so existing decks import unchanged. Blocks are separated by blank lines:
 *
 *   Question :: Answer          one card; several such lines in a row are several cards (also as a list)
 *   Question ::: Answer         plus the reverse card
 *   Question / `?` / Answer     over several lines (`??` = plus the reverse card)
 *   … {{c1::text::hint}} …      cloze, one card per number (a cloze before `?` takes the lines after it as extra text)
 *
 * Headings set the chapter; fenced code, a leading YAML front matter and horizontal rules are skipped. A note id is a trailing
 * ` ^k1a2b3c`. Nothing is dropped silently: every line that yields no card, a line merged into the answer above it and a
 * separator without spaces is reported as a warning for the import preview.
 */
import { cleanText } from "../text";
import { hasCloze } from "./cloze";
import type { NoteKind } from "./cards";
import { fenceOf, findSeparator, isHeading, isRule, splitNoteId, stripListMarker } from "./separator";

export interface ParsedNote {
  kind: NoteKind;
  front: string;
  back: string;
  /** The note's id from the text, or null. */
  id: string | null;
  chapter: string | null;
  /** 1-based lines the note came from. */
  line: number;
  lastLine: number;
}

export type ParseWarningCode =
  /** Lines that form no card (a paragraph, or text before the first `::` of a block). */
  | "ignoredText"
  /** A line without separator in a block of several `::` cards, added to the answer of the card above. */
  | "mergedLine"
  /** `::` with no space next to it, e.g. `std::vector`; not a separator. */
  | "separatorWithoutSpaces"
  /** A separator with nothing in front of or after it. */
  | "emptySide"
  /** The same note id twice; the later note is imported without it. */
  | "duplicateId"
  /** A code fence that never closes; everything after it is skipped. */
  | "unclosedFence";

export interface ParseWarning {
  code: ParseWarningCode;
  line: number;
}

export interface ParsedText {
  notes: ParsedNote[];
  warnings: ParseWarning[];
}

interface Line {
  text: string;
  id: string | null;
  number: number;
}

export function parseCardText(input: string): ParsedText {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const out: ParsedText = { notes: [], warnings: [] };
  let i = 0;
  if (lines[0]?.trim() === "---") {
    let j = 1;
    while (j < lines.length && lines[j]?.trim() !== "---" && lines[j]?.trim() !== "...") j++;
    // Front matter only when it closes: a lone "---" at the top (a rule, a slip) must not swallow the whole file.
    i = j < lines.length ? j + 1 : 1;
  }
  let chapter: string | null = null;
  let block: Line[] = [];
  const flush = () => {
    if (block.length) readBlock(block, chapter, out);
    block = [];
  };
  for (; i < lines.length; i++) {
    const raw = lines[i] ?? "";
    const fence = fenceOf(raw);
    if (fence) {
      flush();
      const start = i;
      i++;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith(fence)) i++;
      if (i >= lines.length) out.warnings.push({ code: "unclosedFence", line: start + 1 });
      continue;
    }
    const heading = isHeading(raw);
    if (heading !== null) {
      flush();
      chapter = heading || null;
      continue;
    }
    if (!raw.trim() || isRule(raw)) {
      flush();
      continue;
    }
    const { text, id } = splitNoteId(raw);
    block.push({ text, id, number: i + 1 });
  }
  flush();
  markDuplicateIds(out);
  return out;
}

const join = (lines: readonly Line[]) => cleanText(lines.map((l) => l.text).join("\n"));
const lastId = (lines: readonly Line[]) => [...lines].reverse().find((l) => l.id)?.id ?? null;

function addNote(
  out: ParsedText,
  kind: NoteKind,
  front: string,
  back: string,
  lines: readonly Line[],
  chapter: string | null,
) {
  const first = lines[0] as Line;
  const last = lines[lines.length - 1] as Line;
  if (!front || (!back && kind !== "cloze")) {
    out.warnings.push({ code: "emptySide", line: first.number });
    return;
  }
  out.notes.push({ kind, front, back, id: lastId(lines), chapter, line: first.number, lastLine: last.number });
}

function readBlock(block: readonly Line[], chapter: string | null, out: ParsedText) {
  const first = block[0] as Line;
  const question = block.findIndex((l) => l.text.trim() === "?" || l.text.trim() === "??");
  if (question >= 0) {
    const front = join(block.slice(0, question));
    const kind = hasCloze(front) ? "cloze" : (block[question] as Line).text.trim() === "??" ? "reversed" : "basic";
    addNote(out, kind, front, join(block.slice(question + 1)), block, chapter);
    return;
  }
  const all = join(block);
  if (hasCloze(all)) {
    addNote(out, "cloze", all, "", block, chapter);
    return;
  }
  const matches = block.map((l) => findSeparator(l.text));
  const cardLines = matches.filter((m) => m.kind === "separator").length;
  matches.forEach((m, j) => {
    if (m.kind === "spaceless") out.warnings.push({ code: "separatorWithoutSpaces", line: (block[j] as Line).number });
  });
  if (!cardLines) {
    out.warnings.push({ code: "ignoredText", line: first.number });
    return;
  }
  const leading = matches.findIndex((m) => m.kind === "separator");
  if (leading > 0) out.warnings.push({ code: "ignoredText", line: first.number });
  for (let j = leading; j < block.length; j++) {
    const match = matches[j];
    if (match?.kind !== "separator") continue;
    let end = j + 1;
    while (end < block.length && matches[end]?.kind !== "separator") end++;
    const lines = block.slice(j, end);
    if (cardLines > 1)
      for (const extra of lines.slice(1)) out.warnings.push({ code: "mergedLine", line: extra.number });
    const head = lines[0] as Line;
    const front = cleanText(stripListMarker(head.text.slice(0, match.index)));
    const rest = [{ ...head, text: head.text.slice(match.index + match.length) }, ...lines.slice(1)];
    addNote(out, match.length === 3 ? "reversed" : "basic", front, join(rest), lines, chapter);
  }
}

function markDuplicateIds(out: ParsedText) {
  const seen = new Set<string>();
  for (const note of out.notes) {
    if (!note.id) continue;
    if (seen.has(note.id)) {
      out.warnings.push({ code: "duplicateId", line: note.line });
      note.id = null;
    } else seen.add(note.id);
  }
  out.warnings.sort((a, b) => a.line - b.line);
}
