/**
 * `readSentDeck` as it was at 132c4c4d, before a block of one-line cards was read one note per line: the equivalence test
 * (`sentDeckEquivalence.test.ts`) checks that every text it took reads the same today. Test-only; never exported.
 */
import { cleanText, hasInvisible, utf8Length } from "../../text";
import { cardsOfNote, type NoteKind } from "../cards";
import { hasCloze, maskClozes } from "../cloze";
import { parseCardText, type ParsedNote, type ParseWarningCode } from "../parseText";
import { fenceOf, findSeparator, splitNoteId } from "../separator";

const SENT_DECK_CAPS = {
  /** UTF-8 bytes of the text as sent. */
  bytes: 16_000,
  /** Lines of the text as sent; a final line break starts none. */
  lines: 400,
  cards: 1_000,
} as const;

type SentDeckCap = keyof typeof SENT_DECK_CAPS;

/** Lines that yield no card: the parser's, plus what it skips without a word and a note without a card. */
type LostLineCode =
  | "ignoredText"
  | "emptySide"
  | "unclosedFence"
  /** A fenced code block (other than one fence around the whole text). */
  | "codeBlock"
  /** A YAML front matter: `---` on the first line, up to the next `---` or `...` (or the end). */
  | "frontMatter"
  /** A cloze note whose gaps are all `c0`. */
  | "noCard"
  /** A gap opening (`{{c1::`) that never closes: the parser reads it as text, or its `::` as a separator. */
  | "unclosedCloze"
  /**
   * A line the block's note swallows although it reads as a card of its own: a `::` line in a cloze note's text that no gap
   * touches, a `::` line in a `?` card's question, answer or a cloze's extra text, a gap in that answer or extra text (outside
   * inline code and `$…$`), or a second `?`/`??` line. Only a blank line makes a new note.
   */
  | "mixedBlock";

/** Lines read into a card, maybe not as the sender meant: reported, the deck is still taken. */
type KeptLineCode = "mergedLine" | "separatorWithoutSpaces";

interface ReportedLine<Code> {
  code: Code;
  /** 1-based, in the text as sent. */
  line: number;
}

interface SentNote {
  kind: NoteKind;
  front: string;
  back: string;
  chapter: string | null;
  /** Never an id: the app gives every note of a sent deck a fresh one. */
  id: null;
  /** 1-based lines in the text as sent. */
  line: number;
  lastLine: number;
}

type SentDeckResult =
  /** Over a cap; for bytes and lines nothing was parsed. */
  | { kind: "overCap"; cap: SentDeckCap; max: number; actual: number }
  | { kind: "linesLost"; lost: ReportedLine<LostLineCode>[]; kept: ReportedLine<KeptLineCode>[] }
  /** No line lost and no card either (blank, or only headings and rules). */
  | { kind: "empty" }
  | { kind: "deck"; notes: SentNote[]; cards: number; kept: ReportedLine<KeptLineCode>[] };

export function readSentDeckBefore(text: string): SentDeckResult {
  const bytes = utf8Length(text);
  if (bytes > SENT_DECK_CAPS.bytes) return overCap("bytes", bytes);
  const sent = text.replace(/\r\n?/g, "\n").split("\n");
  if (sent[sent.length - 1] === "") sent.pop();
  if (sent.length > SENT_DECK_CAPS.lines) return overCap("lines", sent.length);

  const { lines, offset } = unwrapFence(sent);
  const parsed = parseCardText(lines.join("\n"));
  const lost: ReportedLine<LostLineCode>[] = skippedLines(lines).map((r) => ({ code: r.code, line: r.line + offset }));
  const kept: ReportedLine<KeptLineCode>[] = [];
  for (const warning of parsed.warnings) {
    const reported = classify(warning.code);
    const line = warning.line + offset;
    if (reported?.lost) lost.push({ code: reported.lost, line });
    else if (reported?.kept) kept.push({ code: reported.kept, line });
  }
  for (const note of parsed.notes) for (const r of misreadLines(lines, note)) lost.push({ code: r.code, line: r.line + offset });
  const notes: SentNote[] = parsed.notes.map((note) => ({ ...note, id: null, line: note.line + offset, lastLine: note.lastLine + offset }));
  let cards = 0;
  for (const note of notes) {
    const count = cardsOfNote({ id: "", kind: note.kind, front: note.front }).length;
    if (!count) lost.push({ code: "noCard", line: note.line });
    cards += count;
  }

  if (cards > SENT_DECK_CAPS.cards) return overCap("cards", cards);
  if (lost.length) return { kind: "linesLost", lost: lost.sort((a, b) => a.line - b.line), kept };
  if (!notes.length) return { kind: "empty" };
  return { kind: "deck", notes, cards, kept };
}

const overCap = (cap: SentDeckCap, actual: number): SentDeckResult => ({ kind: "overCap", cap, max: SENT_DECK_CAPS[cap], actual });

/** Every parser warning is either lost, kept or moot here; a new warning code doesn't compile until it is sorted in. */
function classify(code: ParseWarningCode): { lost: LostLineCode; kept?: never } | { kept: KeptLineCode; lost?: never } | null {
  switch (code) {
    case "ignoredText":
    case "emptySide":
    case "unclosedFence":
      return { lost: code };
    case "mergedLine":
    case "separatorWithoutSpaces":
      return { kept: code };
    case "duplicateId":
      // Ids are dropped anyway.
      return null;
  }
}

/**
 * Lines of a parsed note the parser read other than an assistant surely meant: a gap opening that never closes, and a line that
 * reads as a card of its own (`mixedBlock`). Lines as the parser sees them (id split off, cleaned); the `?` line found as the
 * parser finds it, on the trimmed line; gaps found per part as it finds them (the text before the `?` line, the text after it),
 * so a gap over several lines counts as closed and a ` :: ` inside a gap, its hint, inline code or `$…$` is no separator.
 */
function misreadLines(lines: readonly string[], note: ParsedNote): ReportedLine<"unclosedCloze" | "mixedBlock">[] {
  const out: ReportedLine<"unclosedCloze" | "mixedBlock">[] = [];
  const raw = lines.slice(note.line - 1, note.lastLine);
  // None can happen on a one-line `::` note without a brace, which is most of a vocabulary deck (a `?` note has two lines).
  if (note.kind !== "cloze" && raw.length === 1 && !raw[0]?.includes("{")) return out;
  const content = raw.map((line) => splitNoteId(line).text);
  const question = content.findIndex((line) => isQuestion(line.trim()));
  // Of the parser's cleaning only dropping invisible characters can make or break a gap or a separator, and few lines hold one.
  const text = content.map((line) => (hasInvisible(line) ? cleanText(line) : line.trim()));
  const parts = question < 0 ? [[0, text.length]] : [[0, question], [question + 1, text.length]];
  for (const [part, [start = 0, end = 0]] of parts.entries()) {
    const partText = text.slice(start, end);
    const masked = maskClozes(partText.join("\n"));
    // After the `?` line a gap makes no card: the parser keeps it as answer or extra text, braces and all. One in inline code or
    // `$…$` is text the student is meant to see.
    const coded = part === 1 ? partText.map(maskCode).join("\n") : "";
    const codeUngapped = part === 1 ? maskClozes(coded) : "";
    let at = 0;
    for (let i = start; i < end; i++) {
      const line = text[i] ?? "";
      const ungapped = masked.slice(at, at + line.length);
      const gapAfterQuestion = part === 1 && codeUngapped.slice(at, at + line.length) !== coded.slice(at, at + line.length);
      at += line.length + 1;
      const number = note.line + i;
      // A gap that closes is masked; an opening left over has no `}}` after it, so one appended closes it.
      if (hasCloze(`${maskCode(ungapped)}}}`)) out.push({ code: "unclosedCloze", line: number });
      // In a `::` note (no `?` line, no gap) the parser read every separator itself.
      const swallowed =
        isQuestion(line) ||
        gapAfterQuestion ||
        ((question >= 0 || note.kind === "cloze") &&
          // A cloze's own line may hold ` :: ` as text; any answer may not. A `?` card's question has no gap, else it would be a
          // cloze, so there `ungapped === line`.
          (part === 1 || ungapped === line) &&
          findSeparator(line).kind === "separator");
      if (swallowed) out.push({ code: "mixedBlock", line: number });
    }
  }
  return out;
}

const isQuestion = (line: string) => line === "?" || line === "??";

/** Inline code and `$…$` as `findSeparator` masks them on a line: a `{{c1::` there is text the student is meant to see. */
const maskCode = (line: string) =>
  line.replace(/`[^`]*`/g, (m) => "x".repeat(m.length)).replace(/\$[^$]*\$/g, (m) => "x".repeat(m.length));

/** The line that closes the fence opened at `start`, by the parser's rule, or -1. */
function fenceEnd(lines: readonly string[], start: number, fence: string): number {
  for (let i = start + 1; i < lines.length; i++) if ((lines[i] ?? "").trim().startsWith(fence)) return i;
  return -1;
}

/**
 * Assistants often wrap the whole deck in one fence. When the first non-blank line opens a fence that the last non-blank line
 * closes, the parser reads what is between; `offset` maps its line numbers back to the text as sent.
 */
function unwrapFence(lines: string[]): { lines: string[]; offset: number } {
  const first = lines.findIndex((line) => line.trim() !== "");
  let last = lines.length - 1;
  while (last > first && !(lines[last] ?? "").trim()) last--;
  const fence = first >= 0 ? fenceOf(lines[first] ?? "") : null;
  if (!fence || last <= first || fenceEnd(lines, first, fence) !== last) return { lines, offset: 0 };
  return { lines: lines.slice(first + 1, last), offset: first + 1 };
}

/**
 * What `parseCardText` skips without a warning although it may hold cards: a front matter on the first line and closed code
 * fences, found by the parser's own rules. An unclosed fence the parser reports itself.
 */
function skippedLines(lines: readonly string[]): ReportedLine<"codeBlock" | "frontMatter">[] {
  const out: ReportedLine<"codeBlock" | "frontMatter">[] = [];
  let i = 0;
  if (lines[0]?.trim() === "---") {
    out.push({ code: "frontMatter", line: 1 });
    i = 1;
    while (i < lines.length && lines[i]?.trim() !== "---" && lines[i]?.trim() !== "...") i++;
    i++;
  }
  for (; i < lines.length; i++) {
    const fence = fenceOf(lines[i] ?? "");
    if (!fence) continue;
    const end = fenceEnd(lines, i, fence);
    if (end < 0) break;
    out.push({ code: "codeBlock", line: i + 1 });
    i = end;
  }
  return out;
}
