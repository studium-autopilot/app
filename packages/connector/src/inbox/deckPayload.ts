/**
 * A sent deck as the inbox keeps it and the app imports it: the notes `readSentDeck` parsed, exactly as the agent was told, so the
 * app never parses the agent's text again. Compact: the chapters once, each note as `[kind, front, back, chapter index]`, the lines
 * read into a card with a remark as `[line, code]`. The app reads it strictly (`readDeckPayload`): it comes over the network, and
 * the server that sealed it is not the student's.
 */
import {
  cleanLine,
  isStoredModuleCode,
  SENT_DECK_CAPS,
  type CardTextCaps,
  type KeptLineCode,
  type NoteKind,
  type ReportedLine,
  type SentNote,
} from "@studium-autopilot/core";

/** A deck's name after cleaning, in characters (code points). */
export const MAX_DECK_TITLE = 60;
/** How long a sent deck waits for the student before the server deletes it; the app's consent names it. */
export const DECK_DAYS = 14;

export type PayloadNote = [kind: NoteKind, front: string, back: string, chapter: number | null];

export interface DeckPayload {
  v: 1;
  title: string;
  module: string | null;
  chapters: string[];
  notes: PayloadNote[];
  lines: [line: number, code: KeptLineCode][];
}

/** A note as the app imports it: a new note with a fresh id, under its chapter (a heading in the agent's text). */
export interface DeckNote {
  kind: NoteKind;
  front: string;
  back: string;
  chapter: string | null;
}

/** The notes with their chapters once in a list, each note naming its chapter by its place there. */
export function withChapters(notes: readonly Omit<SentNote, "id">[]): { chapters: string[]; notes: PayloadNote[] } {
  const chapters: string[] = [];
  const index = new Map<string, number>();
  const chapterOf = (name: string | null) => {
    if (name === null) return null;
    let at = index.get(name);
    if (at === undefined) {
      at = chapters.push(name) - 1;
      index.set(name, at);
    }
    return at;
  };
  return {
    notes: notes.map((note): PayloadNote => [note.kind, note.front, note.back, chapterOf(note.chapter)]),
    chapters,
  };
}

export function deckPayload(
  title: string,
  module: string | null,
  notes: readonly SentNote[],
  kept: readonly ReportedLine<KeptLineCode>[],
): DeckPayload {
  return {
    v: 1,
    title,
    module,
    ...withChapters(notes),
    lines: [...kept].sort((a, b) => a.line - b.line).map((one): [number, KeptLineCode] => [one.line, one.code]),
  };
}

export const deckNotes = (payload: DeckPayload): DeckNote[] =>
  payload.notes.map(([kind, front, back, chapter]) => ({
    kind,
    front,
    back,
    chapter: chapter === null ? null : (payload.chapters[chapter] ?? null),
  }));

const KINDS: readonly string[] = ["basic", "reversed", "cloze"] satisfies NoteKind[];
const KEPT: readonly string[] = ["mergedLine", "separatorWithoutSpaces"] satisfies KeptLineCode[];
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const isIndex = (value: unknown, below: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < below;

export function noteOf(value: unknown, chapters: number, caps: CardTextCaps): PayloadNote | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const [kind, front, back, chapter] = value as unknown[];
  if (
    typeof kind !== "string" ||
    !KINDS.includes(kind) ||
    !isText(front, caps.bytes) ||
    front === "" ||
    !isText(back, caps.bytes)
  )
    return null;
  if (chapter !== null && !isIndex(chapter, chapters)) return null;
  return [kind as NoteKind, front, back, chapter];
}

/** A title as the server sends one: `cleanLine` would change nothing of it, and it has at most `MAX_DECK_TITLE` characters. */
export const isDeckTitle = (value: unknown): value is string =>
  isText(value, 4 * MAX_DECK_TITLE) &&
  value !== "" &&
  cleanLine(value) === value &&
  [...value].length <= MAX_DECK_TITLE;

export const chaptersOf = (value: unknown, caps: CardTextCaps): string[] | null =>
  Array.isArray(value) && value.length <= caps.lines && value.every((name) => isText(name, caps.bytes))
    ? [...(value as string[])]
    : null;

/**
 * The payload, rebuilt field by field (so two equal decks serialise alike), or null when anything isn't what `deckPayload` makes:
 * a title the server's `cleanLine` would change (a control or bidi character, a run of spaces) isn't one the server sent. `caps`:
 * what this deck's way to the app takes (`CARD_TEXT_CAPS` for one that travels as a plan change).
 */
export function readDeckPayload(value: unknown, caps: CardTextCaps = SENT_DECK_CAPS): DeckPayload | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const { title, module, notes, lines } = raw;
  const chapters = chaptersOf(raw.chapters, caps);
  if (raw.v !== 1 || !isDeckTitle(title) || chapters === null) return null;
  if (module !== null && !isStoredModuleCode(module)) return null;
  if (!Array.isArray(notes) || notes.length === 0 || notes.length > caps.cards) return null;
  const read = notes.map((note) => noteOf(note, chapters.length, caps));
  if (!read.every((note): note is PayloadNote => note !== null)) return null;
  if (!Array.isArray(lines) || lines.length > caps.lines) return null;
  const kept: [number, KeptLineCode][] = [];
  for (const line of lines as unknown[]) {
    if (
      !Array.isArray(line) ||
      line.length !== 2 ||
      !isIndex(line[0], caps.lines + 1) ||
      line[0] === 0 ||
      !KEPT.includes(line[1] as string)
    )
      return null;
    kept.push([line[0], line[1] as KeptLineCode]);
  }
  return {
    v: 1,
    title,
    module: module as string | null,
    chapters,
    notes: read,
    lines: kept,
  };
}
