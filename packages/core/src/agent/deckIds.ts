/**
 * Deck ids as an assistant writes them (`delete_flashcards`): the snapshot's deck ids (`AgentDeck.id`), separated by commas or
 * spaces, or a list of them. The app makes them (`deck-` and base-36 characters, the demo's `demo-deck-…`), so the grammar is
 * that of an id and nothing a deck's name could need: a name is never taken for an id.
 */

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

export function parseDeckIds(text: string): DeckIdsRead {
  const ids = new Set<string>();
  for (const token of text.split(SEPARATORS)) {
    if (token === "") continue;
    if (!isAgentDeckId(token)) return { kind: "invalid", token: token.slice(0, 40) };
    ids.add(token);
  }
  // A Set keeps the first occurrence's order, and a long list costs no quadratic scan before the cap refuses it.
  return { kind: "ok", ids: [...ids] };
}
