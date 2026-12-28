/**
 * What the student has put into a deck an assistant sent: ratings, and changes of their own. Rückgängig asks before such a deck
 * goes (`connector/deckArrivals.ts`). Read inside the transaction that would delete it, so nothing comes between.
 */
import { cardsOfNote, type DeckId } from "@studium-autopilot/core";
import type { Db } from "../data/db";
import type { StoredNote } from "../data/learningRepo";

export interface DeckUse {
  /** One of its cards was rated. */
  learnt: boolean;
  /** The deck or a card of it was edited, added, deleted or suspended since it arrived. */
  changed: boolean;
}

interface DeckRowStamp {
  deck: string;
  kind: string;
  updated_at: number;
  origin: string;
}

/**
 * The use of each deck of `arrived`, given with the time its arrival stamped all of its rows with: one stamped later is a change,
 * a deleted card's tombstone too, and so is one that Rückgängig brought back after an assistant deleted the deck. A record from before that time was kept has none; there the rows count as untouched while they
 * still share the deck's own.
 */
export async function deckUse(
  tx: Db,
  arrived: ReadonlyMap<DeckId, number | undefined>,
  notes: readonly StoredNote[],
): Promise<Map<DeckId, DeckUse>> {
  const ids = async (sql: string) => new Set((await tx.all<{ card_id: string }>(sql)).map((row) => row.card_id));
  const rated = await ids("SELECT DISTINCT card_id FROM review_log");
  const suspended = await ids("SELECT card_id FROM card_state WHERE suspended = 1");
  const rows = await tx.all<DeckRowStamp>(
    `SELECT kind, updated_at, origin, CASE kind WHEN 'deck' THEN key ELSE json_extract(value, '$.deckId') END AS deck
       FROM user_row WHERE kind IN ('deck', 'note')`,
  );
  const stamps = new Map(arrived);
  for (const row of rows)
    if (row.kind === "deck" && arrived.has(row.deck) && arrived.get(row.deck) === undefined)
      stamps.set(row.deck, row.updated_at);
  const use = new Map([...arrived.keys()].map((id): [DeckId, DeckUse] => [id, { learnt: false, changed: false }]));
  for (const row of rows) {
    const one = use.get(row.deck);
    // What an assistant changed in the deck since isn't the student's to lose.
    if (one && row.origin !== "assistant" && row.updated_at !== stamps.get(row.deck)) one.changed = true;
  }
  for (const note of notes) {
    const one = use.get(note.deckId);
    if (!one) continue;
    for (const { id } of cardsOfNote(note)) {
      if (rated.has(id)) one.learnt = true;
      if (suspended.has(id)) one.changed = true;
    }
  }
  return use;
}
