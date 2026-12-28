/**
 * Deck ids as an assistant writes them (`delete_flashcards`): the snapshot's deck ids (`AgentDeck.id`), separated by commas or
 * spaces, or a list of them. The app makes them (`deck-` and base-36 characters, the demo's `demo-deck-…`), so the grammar is
 * that of an id and nothing a deck's name could need: a name is never taken for an id. Note ids likewise (`update_flashcards`).
 */
import { NOTE_ID, type NoteId } from "../learning/cards";

/** Decks one change deletes at most. */
export const MAX_DECK_IDS = 20;

const SEPARATORS = /[\s,]+/;

export function isAgentDeckId(value: unknown): boolean {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
}

export type DeckIdsRead =
  /** The ids in their order, each once; none for a text of separators only. */
  | { kind: "ok"; ids: string[] }
  /** The first token that isn't an id, at most 40 characters of it. */
  | { kind: "invalid"; token: string };

function parseIds(text: string, isId: (token: string) => boolean): DeckIdsRead {
  const ids = new Set<string>();
  for (const token of text.split(SEPARATORS)) {
    if (token === "") continue;
    if (!isId(token)) return { kind: "invalid", token: token.slice(0, 40) };
    ids.add(token);
  }
  // A Set keeps the first occurrence's order, and a long list costs no quadratic scan before the cap refuses it.
  return { kind: "ok", ids: [...ids] };
}

export const parseDeckIds = (text: string): DeckIdsRead => parseIds(text, isAgentDeckId);

/** Notes one change of a deck deletes at most. */
export const MAX_NOTE_IDS = 200;

export const isAgentNoteId = (value: unknown): value is NoteId => typeof value === "string" && NOTE_ID.test(value);

/** Note ids as `flashcards` lists them (`k1a2b3c`), also as the card text writes them (`^k1a2b3c`). */
export const parseNoteIds = (text: string): DeckIdsRead => parseIds(text.replaceAll("^", " "), isAgentNoteId);
