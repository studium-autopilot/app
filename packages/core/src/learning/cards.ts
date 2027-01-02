/**
 * Decks, notes and cards. A note is what the student writes (front and back, or a cloze text); it yields one card (basic), two
 * (reversed: `<id>` and `<id>-r`) or one per cloze number (`<id>-c1`, `<id>-c2` …). Card ids derive from the note id, so the
 * plugin's `^k…` ids and review logs carry over unchanged, and editing a note keeps its cards' history.
 */
import type { ModuleCode } from "../moduleCode";
import { clozeNumbers } from "./cloze";
import type { CardId } from "./events";

export type NoteId = string;
export type DeckId = string;
export type NoteKind = "basic" | "reversed" | "cloze";

export interface Deck {
  id: DeckId;
  /** Module the deck belongs to; several decks of one module are its sub-decks. Null for a deck of its own. */
  moduleCode: ModuleCode | null;
  title: string;
  paused: boolean;
}

export interface Note {
  id: NoteId;
  deckId: DeckId;
  kind: NoteKind;
  front: string;
  /** Answer; for cloze notes optional extra text shown with the answer. */
  back: string;
  /** Heading the note stood under in an import ("chapter"), or null. */
  chapter: string | null;
  /** Order within the deck. */
  position: number;
}

export interface CardRef {
  id: CardId;
  noteId: NoteId;
  /** 0 forward, 1 reverse, n cloze number. */
  ord: number;
}

/** The ids the plugin assigns (` ^k1a2b3c`); new notes in the app get the same form. */
export const NOTE_ID = /^k[0-9a-z]{6}$/;

/** Limits apply per day to this key: the module, or the deck itself when it has no module. */
export function limitKey(deck: Pick<Deck, "id" | "moduleCode">): string {
  return deck.moduleCode ?? `deck:${deck.id}`;
}

export function cardsOfNote(note: Pick<Note, "id" | "kind" | "front">): CardRef[] {
  if (note.kind === "cloze") {
    return clozeNumbers(note.front).map((n) => ({ id: `${note.id}-c${n}`, noteId: note.id, ord: n }));
  }
  const forward: CardRef = { id: note.id, noteId: note.id, ord: 0 };
  return note.kind === "reversed" ? [forward, { id: `${note.id}-r`, noteId: note.id, ord: 1 }] : [forward];
}

/**
 * A fresh note id in the plugin's form. `random` returns numbers in [0, 1) (the app passes a crypto-backed source);
 * `taken` rejects ids already used.
 */
export function newNoteId(random: () => number, taken: (id: NoteId) => boolean): NoteId {
  for (;;) {
    let id = "k";
    for (let i = 0; i < 6; i++) id += Math.floor(random() * 36).toString(36);
    if (!taken(id)) return id;
  }
}

export type CardFace =
  | { kind: "text"; prompt: string; answer: string }
  /** `active`: the number of the gap this card asks. */
  | { kind: "cloze"; text: string; active: number; extra: string };

/** What a card shows. For cloze cards the app hides the active gap on the front and reveals it on the back. */
export function cardFace(note: Pick<Note, "kind" | "front" | "back">, ord: number): CardFace {
  if (note.kind === "cloze") return { kind: "cloze", text: note.front, active: ord, extra: note.back };
  return ord === 1
    ? { kind: "text", prompt: note.back, answer: note.front }
    : { kind: "text", prompt: note.front, answer: note.back };
}
