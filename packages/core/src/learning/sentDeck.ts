/**
 * A deck an AI assistant sends through the connector: card text in `parseCardText`'s format. The connector queues it only when
 * no line is lost and stores these notes, so the app imports exactly what the assistant was told and never parses again. The
 * byte and line caps hold before anything is parsed. A sent deck always becomes a new deck, so its notes carry no ids: an id
 * from the text would let a stranger's text update a note the student already has. Only `readCardEdits` keeps them, for the tool
 * that names one deck of the student's and changes the notes of that deck alone.
 */
import { cleanText, hasInvisible, utf8Length } from "../text";
import { cardsOfNote, type NoteId, type NoteKind } from "./cards";
import { hasCloze, maskClozes } from "./cloze";
import { parseCardText, type ParsedNote, type ParseWarningCode } from "./parseText";
import { fenceOf, findSeparator, splitNoteId, stripListMarker } from "./separator";

/** What one text of cards may hold. */
export interface CardTextCaps {
  /** UTF-8 bytes of the text as sent. */
  bytes: number;
  /** Lines of the text as sent; a final line break starts none. */
  lines: number;
  cards: number;
}

/** What an app before consent 8 takes: its reader refuses a deck past them, so they stay what they were. */
export const SENT_DECK_CAPS: CardTextCaps = { bytes: 16_000, lines: 400, cards: 1_000 };

/**
 * What an app from consent 8 on takes. The server parses the text within a Worker's 10 ms: 32,000 bytes of vocabulary take 4 to
 * 6 ms on a PC, 48,000 up to 9.
 */
export const CARD_TEXT_CAPS: CardTextCaps = { bytes: 32_000, lines: 800, cards: 2_000 };

export type SentDeckCap = keyof CardTextCaps;

/** Lines that yield no card: the parser's, plus what it skips without a word and a note without a card. */
export type LostLineCode =
  | "ignoredText"
  | "emptySide"
  | "unclosedFence"
  /** The same note id twice (`readCardEdits`): the later note would be added as a copy. */
  | "duplicateId"
  /** A `::` line that rewrites a note (`readCardEdits`) and starts like a list item: the parser drops the marker. */
  | "rewriteLosesMarker"
  /** Such a line with a second separator: which one ends the front is a guess. */
  | "rewriteSplitsTwice"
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
   * inline code and `$…$`), or a second `?`/`??` line. A blank line makes a new note; so does every line of the block, when each
   * is a card alone (`cardPerLine`).
   */
  | "mixedBlock";

/** Lines read into a card, maybe not as the sender meant: reported, the deck is still taken. */
export type KeptLineCode = "mergedLine" | "separatorWithoutSpaces";

export interface ReportedLine<Code> {
  code: Code;
  /** 1-based, in the text as sent. */
  line: number;
}

export interface SentNote {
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

type Read<Note> =
  /** Over a cap; for bytes and lines nothing was parsed. */
  | { kind: "overCap"; cap: SentDeckCap; max: number; actual: number }
  | { kind: "linesLost"; lost: ReportedLine<LostLineCode>[]; kept: ReportedLine<KeptLineCode>[] }
  /** No line lost and no card either (blank, or only headings and rules). */
  | { kind: "empty" }
  | { kind: "deck"; notes: Note[]; cards: number; kept: ReportedLine<KeptLineCode>[] };

export type SentDeckResult = Read<SentNote>;

export const readSentDeck = (text: string, caps: CardTextCaps = SENT_DECK_CAPS): SentDeckResult =>
  readCards(text, caps, false) as SentDeckResult;

/** A note of `readCardEdits`: with the id its text carries (` ^k1a2b3c`), a note of the deck to change; without, a new one. */
export type EditedNote = Omit<SentNote, "id"> & { id: NoteId | null };

/** Cards for a deck the student has, in the same format and as strictly, each note with the id its text carries. */
export const readCardEdits = (text: string, caps: CardTextCaps = CARD_TEXT_CAPS): Read<EditedNote> =>
  readCards(text, caps, true);

function readCards(text: string, caps: CardTextCaps, ids: boolean): Read<EditedNote> {
  const overCap = (cap: SentDeckCap, actual: number) => ({ kind: "overCap", cap, max: caps[cap], actual }) as const;
  const bytes = utf8Length(text);
  if (bytes > caps.bytes) return overCap("bytes", bytes);
  const sent = text.replace(/\r\n?/g, "\n").split("\n");
  if (sent[sent.length - 1] === "") sent.pop();
  if (sent.length > caps.lines) return overCap("lines", sent.length);

  const { lines, offset } = unwrapFence(sent);
  const read = readLines(lines, ids);
  const shift = <T extends { line: number }>(r: T): T => ({ ...r, line: r.line + offset });
  const lost = [...read.lost, ...(ids ? unclearEdits(lines, read.notes) : [])].map(shift);
  const kept = read.kept.map(shift);
  const notes: EditedNote[] = read.notes.map((note) => ({
    ...note,
    id: ids ? note.id : null,
    line: note.line + offset,
    lastLine: note.lastLine + offset,
  }));

  if (read.cards > caps.cards) return overCap("cards", read.cards);
  if (lost.length) return { kind: "linesLost", lost: lost.sort((a, b) => a.line - b.line), kept };
  if (!notes.length) return { kind: "empty" };
  return { kind: "deck", notes, cards: read.cards, kept };
}

type EditCode = "duplicateId" | "rewriteLosesMarker" | "rewriteSplitsTwice";

/**
 * Why a rewritten note's `::` line may split otherwise than meant: "2. Schritt :: … ^k1a2b3c" would take the "2." out of the
 * student's question, "std :: vector :: … ^k1a2b3c" would leave "std" of it. In a new card either is the sender's text.
 */
function misSplit(lines: readonly string[], note: ParsedNote): EditCode | null {
  const own = lines.slice(note.line - 1, note.lastLine).map((line) => splitNoteId(line).text);
  const head = own[0] ?? "";
  const separator = findSeparator(head);
  if (note.kind === "cloze" || separator.kind !== "separator" || own.some((line) => isQuestion(line.trim())))
    return null;
  if (stripListMarker(head) !== head) return "rewriteLosesMarker";
  const answer = head.slice(separator.index + separator.length);
  return findSeparator(answer).kind === "separator" ? "rewriteSplitsTwice" : null;
}

/** What `readCardEdits` refuses besides a lost line. Ids over the final notes: the parser saw a split block as one note with one id. */
function unclearEdits(lines: readonly string[], notes: readonly ParsedNote[]): ReportedLine<EditCode>[] {
  const out: ReportedLine<EditCode>[] = [];
  const seen = new Set<string>();
  for (const note of notes) {
    if (note.id === null) continue;
    const code = seen.has(note.id) ? "duplicateId" : misSplit(lines, note);
    if (code !== null) out.push({ code, line: note.line });
    seen.add(note.id);
  }
  return out;
}

interface Reading {
  notes: ParsedNote[];
  cards: number;
  lost: ReportedLine<LostLineCode>[];
  kept: ReportedLine<KeptLineCode>[];
}

/** The notes of `lines` (the text after unwrapping) and what became of its lines, numbered in `lines`; `ids`: their ids count. */
function readLines(lines: readonly string[], ids: boolean): Reading {
  const parsed = parseCardText(lines.join("\n"));
  const read: Reading = { notes: [], cards: 0, lost: skippedLines(lines), kept: [] };
  for (const warning of parsed.warnings) {
    const reported = classify(warning.code, ids);
    if (reported?.lost) read.lost.push({ code: reported.lost, line: warning.line });
    else if (reported?.kept) read.kept.push({ code: reported.kept, line: warning.line });
  }
  for (const note of parsed.notes) {
    const misread = misreadLines(lines, note);
    // Only a note of several lines that loses a line is split: every text taken before the split existed reads as it did, and
    // a line read alone is never split again.
    const split = misread.length && note.lastLine > note.line ? cardPerLine(lines, note, ids) : null;
    if (!split) read.lost.push(...misread);
    for (const one of split ?? [note]) {
      const count = cardsOfNote({ id: "", kind: one.kind, front: one.front }).length;
      if (!count) read.lost.push({ code: "noCard", line: one.line });
      read.notes.push(one);
      read.cards += count;
    }
  }
  return read;
}

/**
 * A note of several lines each of which, read alone, is one card that loses nothing (a `::`/`:::` line or a one-line cloze), as
 * one note per line, as if blank lines stood between them; null when a line isn't. "One card per line" is what the tool tells an
 * assistant, and `Q :: A` lines beside a one-line cloze were one cloze note that swallowed them (`mixedBlock`). Called only for a
 * note that loses a line.
 */
function cardPerLine(lines: readonly string[], note: ParsedNote, ids: boolean): ParsedNote[] | null {
  const own = lines.slice(note.line - 1, note.lastLine);
  // Every line its own block, read in one pass with a blank line between them (line k at 2k − 1): the same as reading each alone,
  // since a note's lines hold no heading, fence or front matter, and linear in the note. A line yields at most one note, and no
  // kept line (`mergedLine` needs two lines, `separatorWithoutSpaces` a line that is no card).
  const alone = readLines(
    own.flatMap((line, i) => (i ? ["", line] : [line])),
    ids,
  );
  if (alone.lost.length || alone.notes.length !== own.length) return null;
  return alone.notes.map((card) => {
    const line = note.line + (card.line - 1) / 2;
    return { ...card, chapter: note.chapter, line, lastLine: line };
  });
}

/** Every parser warning is either lost, kept or moot here; a new warning code doesn't compile until it is sorted in. */
function classify(
  code: ParseWarningCode,
  ids: boolean,
): { lost: LostLineCode; kept?: never } | { kept: KeptLineCode; lost?: never } | null {
  switch (code) {
    case "ignoredText":
    case "emptySide":
    case "unclosedFence":
      return { lost: code };
    case "mergedLine":
    case "separatorWithoutSpaces":
      return { kept: code };
    case "duplicateId":
      // A sent deck's ids are dropped anyway.
      return ids ? { lost: code } : null;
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
  const parts =
    question < 0
      ? [[0, text.length]]
      : [
          [0, question],
          [question + 1, text.length],
        ];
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
      const gapAfterQuestion =
        part === 1 && codeUngapped.slice(at, at + line.length) !== coded.slice(at, at + line.length);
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
    let end = 1;
    while (end < lines.length && lines[end]?.trim() !== "---" && lines[end]?.trim() !== "...") end++;
    // As the parser: only a front matter that closes is one; a lone "---" on top is just skipped.
    if (end < lines.length) out.push({ code: "frontMatter", line: 1 });
    i = end < lines.length ? end + 1 : 1;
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
