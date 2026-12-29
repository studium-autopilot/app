/**
 * Decks deleted with their notes, and brought back. The student's Löschen and a deletion a linked assistant sent
 * (`assistantChanges.ts`) do the same: a tombstone for the deck and for each note, so the cards' history stays in the log and
 * comes back with the same ids. The assistant's count from when it was sent (`weighed`), so what the student wrote after that on
 * another device stays once the devices merge. Rückgängig puts back what the tombstones keep: the deck at its place in the list
 * and the notes the deletion took, where nothing brought them back since.
 */
import type { DeckId } from "@studium-autopilot/core";
import {
  deleteDeck,
  deletedDeck,
  deletedNote,
  deleteNote,
  noteVersions,
  putDeck,
  putNote,
  storedDecks,
  storedNotes,
  type StoredNote,
} from "../data/learningRepo";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import { weighed, type Written } from "../data/userRepo";
import type { Write } from "../data/userRows";
import type { DeletedDeck } from "../state/assistantChanges";

/**
 * The deck and every note it has as stored (one another device added a moment ago too), in the caller's transaction. `stored`: every
 * note as that transaction read it, for a caller that deletes many decks. `write`: whose deletion it is, the student's now unless
 * said otherwise.
 */
export async function deleteDeckWithNotes(
  tx: SyncedTx,
  at: Stamp,
  deckId: DeckId,
  { stored, write }: { stored?: readonly StoredNote[]; write?: Write } = {},
): Promise<string[]> {
  const notes = (stored ?? (await storedNotes(tx))).filter((n) => n.deckId === deckId).map((n) => n.id);
  for (const id of notes) await deleteNote(tx, id, at, write);
  await deleteDeck(tx, deckId, at, write);
  return notes;
}

/**
 * Whether the deck or a note of it was written after `sent` (here or on a device whose rows merged since): then a deletion sent
 * before doesn't take it, as a later edit of the student's wins over an assistant's tick (`planOutcome.ts`). An assistant's later
 * change counts too: its rows would outlive the deletion, so the deck stays whole.
 */
async function editedSince(tx: SyncedTx, deckId: DeckId, sent: number): Promise<boolean> {
  const row = await tx.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM user_row WHERE COALESCE(effective_at, updated_at) > ?
       AND ((kind = 'deck' AND key = ?) OR (kind = 'note' AND json_extract(value, '$.deckId') = ?))`,
    [sent, deckId, deckId],
  );
  return (row?.n ?? 0) > 0;
}

/**
 * The decks of `ids` that are there, each with its notes, in the order named. `gone`: those that weren't (deleted already);
 * `kept`: those changed after the deletion was sent (`assistant.at`), which stay.
 */
export async function deleteNamedDecks(
  tx: SyncedTx,
  at: Stamp,
  ids: readonly DeckId[],
  assistant: Written,
): Promise<{ deleted: DeletedDeck[]; gone: number; kept: number }> {
  const live = new Map((await storedDecks(tx)).map((deck) => [deck.id, deck]));
  const deleted: DeletedDeck[] = [];
  let kept = 0;
  for (const id of ids) {
    const deck = live.get(id);
    if (!deck) continue;
    if (await editedSince(tx, id, assistant.at)) {
      kept += 1;
      continue;
    }
    const wrote = [...(await noteVersions(tx, id))].flatMap(([note, { origin, stamp }]) =>
      origin === "assistant" ? [[note, stamp] as const] : [],
    );
    const notes = await deleteDeckWithNotes(tx, at, id, { write: weighed(assistant) });
    const versions = wrote.length ? { wrote: Object.fromEntries(wrote) } : {};
    deleted.push({ id, title: deck.title, notes, at: at.at, by: at.by, ...versions });
  }
  return { deleted, gone: ids.length - deleted.length - kept, kept };
}

/** Whether the row's tombstone is still the one `deletion` wrote (its stamp, time and device); true for a record without one. */
export async function sameTombstone(
  tx: SyncedTx,
  kind: "deck" | "note",
  key: string,
  deletion: Pick<DeletedDeck, "at" | "by">,
): Promise<boolean> {
  if (deletion.at === undefined) return true;
  const row = await tx.get<{ updated_at: number; updated_by: string }>(
    "SELECT updated_at, updated_by FROM user_row WHERE kind = ? AND key = ? AND deleted = 1",
    [kind, key],
  );
  return (
    row !== undefined &&
    row !== null &&
    row.updated_at === deletion.at &&
    (deletion.by === undefined || row.updated_by === deletion.by)
  );
}

/** The notes a Rückgängig put back, each with the stamp of the assistant's change that had written it; undefined: the student had. */
export type PutBack = ReadonlyMap<string, Stamp | undefined>;

/**
 * Rückgängig for `decks`: each deck still deleted by that deletion (its tombstone's stamp) comes back at its place, with the notes
 * still deleted by it and still its own. A deck or card someone brought back meanwhile, or deleted again since (the student's own
 * Löschen, here or synced), stays as it is; a deck another device's rename kept gets the notes the deletion took from it. Resolves
 * how many decks came back or got notes, and the notes that did (`PutBack`).
 */
export async function restoreDecks(
  tx: SyncedTx,
  at: Stamp,
  decks: readonly DeletedDeck[],
): Promise<{ decks: number; notes: PutBack }> {
  let restored = 0;
  const notes = new Map<string, Stamp | undefined>();
  const live = new Set((await storedDecks(tx)).map((deck) => deck.id));
  for (const one of decks) {
    const held = await deletedDeck(tx, one.id);
    const ours = held !== null && (await sameTombstone(tx, "deck", one.id, one));
    if (!ours && !live.has(one.id)) continue;
    if (ours) await putDeck(tx, held.deck, held.position, at);
    const before = notes.size;
    for (const id of one.notes) {
      const note = await deletedNote(tx, id);
      if (!note || note.deckId !== one.id || !(await sameTombstone(tx, "note", id, one))) continue;
      await putNote(tx, note, at);
      notes.set(id, one.wrote?.[id]);
    }
    if (ours || notes.size > before) restored += 1;
  }
  return { decks: restored, notes };
}
