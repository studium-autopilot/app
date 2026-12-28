/**
 * Rückgängig for the cards a linked assistant changed (`cardChanges.ts`), newest change first: a rewritten note gets its text back, a
 * deleted one comes back, an added one goes, the deck gets its name and module back, each only while it is still as the change left
 * it. What the student edited since stays, also when a later change of the assistant's went over it: that later change gives their
 * version back, and the older one stops there (`Before`). An added card they learnt with stays too. What it writes is the
 * student's (`putRow`).
 */
import {
  deletedNote,
  deleteNote,
  putDeck,
  putNote,
  ratedNotes,
  storedDecks,
  type StoredNote,
} from "../data/learningRepo";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import type { ChangedCards } from "../state/assistantChanges";
import { sameTombstone, type PutBack } from "./deckDeletes";

export interface CardsUndone {
  /** Notes and decks set back. */
  undone: number;
  /** Notes, and decks, the student changed since, each once. */
  kept: number;
  decksKept: number;
}

/** `restored`: the notes of decks the same Rückgängig brought back before (`restoreDecks`). */
export async function undoCards(
  tx: SyncedTx,
  at: Stamp,
  changes: readonly ChangedCards[],
  restored: PutBack = new Map(),
): Promise<CardsUndone> {
  let undone = 0;
  const kept = new Set<string>();
  const decksKept = new Set<string>();
  const back = new Map(restored);
  const rated = changes.some((change) => change.added.length) ? await ratedNotes(tx) : new Set<string>();
  for (const change of changes) {
    const decks = await storedDecks(tx);
    const position = decks.findIndex((one) => one.id === change.deckId);
    const deck = decks[position];
    // The student deleted the deck since: its cards went with it, and none comes back without it.
    if (!deck) continue;
    const asLeft = async (id: string): Promise<boolean | "gone"> => {
      const row = await tx.get<{ at: number; by: string }>(
        "SELECT updated_at AS at, updated_by AS 'by' FROM user_row WHERE kind = 'note' AND key = ? AND deleted = 0",
        [id],
      );
      if (!row) return "gone";
      const stamp = back.has(id) ? back.get(id) : row;
      return stamp !== undefined && stamp.at === change.at && stamp.by === change.by;
    };
    const putBack = async (note: StoredNote, wrote: Stamp | undefined) => {
      await putNote(tx, note, at);
      back.set(note.id, wrote);
      undone += 1;
    };
    for (const id of change.added) {
      const state = await asLeft(id);
      if (state === "gone") continue;
      if (!state || rated.has(id)) kept.add(id);
      else {
        await deleteNote(tx, id, at);
        undone += 1;
      }
    }
    for (const { note, wrote } of change.rewritten) {
      const state = await asLeft(note.id);
      if (state === true) await putBack(note, wrote);
      else if (!state) kept.add(note.id);
    }
    for (const { id, wrote } of change.removed) {
      const note = await deletedNote(tx, id);
      if (note && (await sameTombstone(tx, "note", id, change))) await putBack(note, wrote);
    }
    // By its name and module, not by its stamp: pausing the deck since changes neither.
    const { deckBefore: before } = change;
    if (!before) continue;
    const [title, titleKept] = setBack(deck.title, before.title, change.title);
    const [moduleCode, moduleKept] = setBack(deck.moduleCode, before.moduleCode, change.moduleCode);
    if (titleKept || moduleKept) decksKept.add(deck.id);
    if (title === deck.title && moduleCode === deck.moduleCode) continue;
    await putDeck(tx, { ...deck, title, moduleCode }, position, at);
    undone += 1;
  }
  return { undone, kept: kept.size, decksKept: decksKept.size };
}

/** A value the change moved from `before` to `after`: back to before where it still is as left, else as it is, and whether that is the student's. */
const setBack = <T>(now: T, before: T, after: T): [value: T, kept: boolean] =>
  before === after || now === before ? [now, false] : now === after ? [before, false] : [now, true];
