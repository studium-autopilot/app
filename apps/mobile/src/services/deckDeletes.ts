/**
 * Decks deleted with their notes, and brought back. The student's Löschen and a deletion a linked assistant sent
 * (`assistantChanges.ts`) do the same: a tombstone for the deck and for each note, so the cards' history stays in the log and
 * comes back with the same ids. Rückgängig puts back what the tombstones keep: the deck at its place in the list and the notes
 * the deletion took, where nothing brought them back since.
 */
import type { Deck, DeckId } from "@studium-autopilot/core";
import { deleteDeck, deletedDeck, deletedNote, deleteNote, putDeck, putNote, storedDecks, storedNotes, type StoredNote } from "../data/learningRepo";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import type { DeletedDeck } from "../state/assistantChanges";

/** The deck and every note it has as stored (one another device added a moment ago too), in the caller's transaction. */
export async function deleteDeckWithNotes(tx: SyncedTx, at: Stamp, deckId: DeckId): Promise<string[]> {
  const notes = (await storedNotes(tx)).filter((n) => n.deckId === deckId).map((n) => n.id);
  for (const id of notes) await deleteNote(tx, id, at);
  await deleteDeck(tx, deckId, at);
  return notes;
}

/** The decks of `ids` that are there, each with its notes, in the order named; `gone`: those that weren't (deleted already). */
export async function deleteNamedDecks(tx: SyncedTx, at: Stamp, ids: readonly DeckId[]): Promise<{ deleted: DeletedDeck[]; gone: number }> {
  const live = new Map((await storedDecks(tx)).map((deck) => [deck.id, deck]));
  const deleted: DeletedDeck[] = [];
  for (const id of ids) {
    const deck = live.get(id);
    if (!deck) continue;
    deleted.push({ id, title: deck.title, notes: await deleteDeckWithNotes(tx, at, id) });
  }
  return { deleted, gone: ids.length - deleted.length };
}

/**
 * Rückgängig for `decks`: each deck still deleted comes back at its place, with the notes of its deletion that are still deleted
 * and still its own. A deck someone brought back meanwhile stays as it is. Resolves the decks and notes put back.
 */
export async function restoreDecks(tx: SyncedTx, at: Stamp, decks: readonly DeletedDeck[]): Promise<{ decks: Deck[]; notes: StoredNote[] }> {
  const restored: Deck[] = [];
  const notes: StoredNote[] = [];
  for (const one of decks) {
    const held = await deletedDeck(tx, one.id);
    if (!held) continue;
    await putDeck(tx, held.deck, held.position, at);
    restored.push(held.deck);
    for (const id of one.notes) {
      const note = await deletedNote(tx, id);
      if (!note || note.deckId !== one.id) continue;
      await putNote(tx, note, at);
      notes.push(note);
    }
  }
  return { decks: restored, notes };
}
