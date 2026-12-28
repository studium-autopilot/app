/**
 * Changes a linked assistant sent for the cards of one deck (`PlanChange.cards`, consent 8), applied in the caller's transaction
 * (`assistantChanges.ts`), and the way back. They touch only that deck: a note of another one, or one gone since, is counted and
 * left. What the student changed after the change was sent stays, as over an assistant's tick: a rewritten note counts from when it
 * was sent (`weighed`), and a note they edited since isn't deleted. A rewritten note keeps its id, so its learning progress, its
 * place and, without a new heading, its chapter.
 */
import type { CardsChange } from "@studium-autopilot/connector/client";
import { newNoteId, type ModuleCode } from "@studium-autopilot/core";
import {
  allNoteIds,
  deletedNote,
  deleteNote,
  putDeck,
  putNote,
  storedDecks,
  storedNotes,
  type StoredNote,
} from "../data/learningRepo";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import { weighed, type Written } from "../data/userRepo";
import type { ChangedCards } from "../state/assistantChanges";
import { editedSince, sameTombstone } from "./deckDeletes";

export interface CardsOutcome {
  /** What it wrote; null when that was nothing. */
  record: ChangedCards | null;
  /** Notes the student changed after it was sent: theirs stay. */
  kept: number;
  /** Notes it named that the deck no longer has, all of them when the deck itself is gone. */
  gone: number;
}

const sameText = (a: StoredNote, b: StoredNote) =>
  a.kind === b.kind && a.front === b.front && a.back === b.back && a.chapter === b.chapter;

/** `assistant`: what it writes counts from when it was sent. `knows`: whether the student's catalog has the module. */
export async function applyCards(
  tx: SyncedTx,
  at: Stamp,
  change: CardsChange,
  { assistant, random, knows }: { assistant: Written; random: () => number; knows: (code: ModuleCode) => boolean },
): Promise<CardsOutcome> {
  const decks = await storedDecks(tx);
  const position = decks.findIndex((one) => one.id === change.deck);
  const deck = decks[position];
  if (!deck) return { record: null, kept: 0, gone: change.notes.length + change.remove.length };
  const held = (await storedNotes(tx)).filter((note) => note.deckId === deck.id);
  const live = new Map(held.map((note) => [note.id, note]));
  const taken = new Set((await allNoteIds(tx)).keys());
  const write = weighed(assistant);
  const [added, rewritten, removed]: [string[], StoredNote[], string[]] = [[], [], []];
  let kept = 0;
  let gone = 0;
  let next = held.reduce((max, note) => Math.max(max, note.position), -1) + 1;
  for (const [id, kind, front, back, heading] of change.notes) {
    const chapter = heading === null ? null : (change.chapters[heading] ?? null);
    if (id === null) {
      const note = { id: newNoteId(random, (one) => taken.has(one)), deckId: deck.id, kind, front, back, chapter };
      taken.add(note.id);
      await putNote(tx, { ...note, position: next++, sourceKey: null }, at, write);
      added.push(note.id);
      continue;
    }
    const before = live.get(id);
    if (!before) {
      gone += 1;
      continue;
    }
    const after: StoredNote = { ...before, kind, front, back, chapter: chapter ?? before.chapter };
    if (sameText(before, after)) continue;
    if (await putNote(tx, after, at, write)) rewritten.push(before);
    else kept += 1;
  }
  for (const id of change.remove) {
    if (!live.has(id)) gone += 1;
    else if (await editedSince(tx, { note: id }, assistant.at)) kept += 1;
    else {
      await deleteNote(tx, id, at);
      removed.push(id);
    }
  }
  const moduleCode = change.module !== undefined && knows(change.module) ? change.module : deck.moduleCode;
  const after = { ...deck, title: change.title ?? deck.title, moduleCode };
  const moved =
    (after.title !== deck.title || after.moduleCode !== deck.moduleCode) &&
    (await putDeck(tx, after, position, at, write));
  if (!added.length && !rewritten.length && !removed.length && !moved) return { record: null, kept, gone };
  const left = moved ? after : deck;
  const names = { title: left.title, moduleCode: left.moduleCode };
  const before = moved ? { deckBefore: { title: deck.title, moduleCode: deck.moduleCode } } : {};
  return {
    record: { deckId: deck.id, ...names, added, rewritten, removed, ...before, at: at.at, by: at.by },
    kept,
    gone,
  };
}

/**
 * Rückgängig for `changes`, newest first: a note rewritten gets its text back, a deleted one comes back, an added one goes, the
 * deck gets its name and module back, each only while it is still as the change left it. What the student edited since stays, and so
 * does an added card they learnt with; `kept` counts both. What it writes is the student's (`putRow`). `restored`: the decks and
 * notes the same Rückgängig brought back before; those, and what it puts back here, are as the older change left them.
 */
export async function undoCards(
  tx: SyncedTx,
  at: Stamp,
  changes: readonly ChangedCards[],
  restored: readonly string[] = [],
): Promise<{ undone: number; kept: number }> {
  let undone = 0;
  let kept = 0;
  const back = new Set(restored);
  const there = new Set((await storedDecks(tx)).map((deck) => deck.id));
  for (const change of changes) {
    // The student deleted the deck since: its cards went with it, and none comes back without it.
    if (!there.has(change.deckId)) continue;
    const asLeft = async (kind: "deck" | "note", key: string): Promise<"yes" | "no" | "gone"> => {
      const row = await tx.get<{ updated_at: number; updated_by: string }>(
        "SELECT updated_at, updated_by FROM user_row WHERE kind = ? AND key = ? AND deleted = 0",
        [kind, key],
      );
      if (!row) return "gone";
      return back.has(key) || (row.updated_at === change.at && row.updated_by === change.by) ? "yes" : "no";
    };
    for (const id of change.added) {
      const state = await asLeft("note", id);
      if (state === "yes" && !(await rated(tx, id))) {
        await deleteNote(tx, id, at);
        undone += 1;
      } else if (state !== "gone") kept += 1;
    }
    for (const note of change.rewritten) {
      const state = await asLeft("note", note.id);
      if (state === "yes") {
        await putNote(tx, note, at);
        back.add(note.id);
        undone += 1;
      } else if (state === "no") kept += 1;
    }
    for (const id of change.removed) {
      const note = await deletedNote(tx, id);
      if (!note || !(await sameTombstone(tx, "note", id, change))) continue;
      await putNote(tx, note, at);
      back.add(id);
      undone += 1;
    }
    if (!change.deckBefore || (await asLeft("deck", change.deckId)) !== "yes") continue;
    const decks = await storedDecks(tx);
    const position = decks.findIndex((deck) => deck.id === change.deckId);
    await putDeck(tx, { ...decks[position]!, ...change.deckBefore }, position, at);
    back.add(change.deckId);
    undone += 1;
  }
  return { undone, kept };
}

/** Whether a card of the note was rated: its own id, or it with a side's or a gap's suffix. */
async function rated(tx: SyncedTx, noteId: string): Promise<boolean> {
  const row = await tx.get<{ n: number }>("SELECT COUNT(*) AS n FROM review_log WHERE card_id = ? OR card_id LIKE ?", [
    noteId,
    `${noteId}-%`,
  ]);
  return (row?.n ?? 0) > 0;
}
