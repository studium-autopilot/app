/**
 * What `update_flashcards` sends the app: notes to add, rewrite and delete in one deck of the student's, and the deck's new name
 * or module. It travels as a plan change does (`plan/planChange.ts`, `cards`), so changes of every kind apply in the order they
 * were sent. The ids are the deck's own, checked against the uploaded cards when sent; the app checks them again and never touches
 * a note of another deck. Read strictly: it comes over the network, and the server that sealed it is not the student's.
 */
import {
  CARD_TEXT_CAPS,
  isAgentDeckId,
  isAgentNoteId,
  isStoredModuleCode,
  MAX_NOTE_IDS,
  type ModuleCode,
  type NoteId,
} from "@studium-autopilot/core";
import { chaptersOf, isDeckTitle, noteOf, type PayloadNote } from "../inbox/deckPayload";

/** A note to write: with an id the deck's note it rewrites, else a new one. */
export type ChangedNote = [id: NoteId | null, ...note: PayloadNote];

export interface CardsChange {
  deck: string;
  /** The deck's new name; absent: it stays. */
  title?: string;
  /** The module the deck goes under; absent: it stays. */
  module?: ModuleCode;
  chapters: string[];
  notes: ChangedNote[];
  /** Notes to delete, each once; never one of `notes`. */
  remove: NoteId[];
}

const KNOWN = ["deck", "title", "module", "chapters", "notes", "remove"];

/** The change, rebuilt field by field in one order (equal changes serialise alike), or null when it isn't one the server makes. */
export function readCardsChange(value: unknown): CardsChange | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).some((key) => !KNOWN.includes(key)) || !isAgentDeckId(raw.deck)) return null;
  if (raw.title !== undefined && !isDeckTitle(raw.title)) return null;
  if (raw.module !== undefined && !isStoredModuleCode(raw.module)) return null;
  const chapters = chaptersOf(raw.chapters, CARD_TEXT_CAPS);
  if (chapters === null || !Array.isArray(raw.notes) || raw.notes.length > CARD_TEXT_CAPS.cards) return null;
  const notes: ChangedNote[] = [];
  for (const entry of raw.notes as unknown[]) {
    if (!Array.isArray(entry) || entry.length !== 5) return null;
    const [id, ...rest] = entry as unknown[];
    const note = noteOf(rest, chapters.length, CARD_TEXT_CAPS);
    if (note === null || (id !== null && !isAgentNoteId(id))) return null;
    notes.push([id, ...note]);
  }
  const { remove } = raw;
  if (!Array.isArray(remove) || remove.length > MAX_NOTE_IDS || !remove.every(isAgentNoteId)) return null;
  const named = [...notes.flatMap(([id]) => (id === null ? [] : [id])), ...remove];
  if (new Set(named).size !== named.length) return null;
  if (!notes.length && !remove.length && raw.title === undefined && raw.module === undefined) return null;
  return {
    deck: raw.deck as string,
    ...(raw.title !== undefined ? { title: raw.title as string } : {}),
    ...(raw.module !== undefined ? { module: raw.module as ModuleCode } : {}),
    chapters,
    notes,
    remove: [...remove],
  };
}
