/**
 * Changes a linked assistant sent for the cards of one deck (`PlanChange.cards`, consent 8), applied in the caller's transaction
 * (`assistantChanges.ts`); `cardUndo.ts` is the way back. They touch only that deck: a note of another one, or one gone since, is
 * counted and left. What the student changed after the change was sent stays, as over an assistant's tick: what it writes and
 * deletes counts from when it was sent (`weighed`), here and wherever the student's devices merge. A rewritten note keeps its id, so
 * its learning progress as far as its cards stay the same ones, its place and, without a new heading, its chapter.
 */
import type { CardsChange } from "@studium-autopilot/connector/client";
import { newNoteId, type ModuleCode } from "@studium-autopilot/core";
import {
  allNoteIds,
  deckVersion,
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
import type { RowVersion } from "../data/userRows";
import type { Before, ChangedCards } from "../state/assistantChanges";

export interface CardsOutcome {
  /** What it wrote; null when that was nothing. */
  record: ChangedCards | null;
  /** Notes the student changed after it was sent: theirs stay. */
  kept: number;
  /** Notes it named that the deck no longer has. */
  gone: number;
  /** The deck itself: gone, or renamed or paused by the student after the change was sent, so its name and module stay. */
  deck?: "gone" | "kept";
}

const sameText = (a: StoredNote, b: StoredNote) =>
  a.kind === b.kind && a.front === b.front && a.back === b.back && a.chapter === b.chapter;

/** What a record keeps of a row's version before the change (`Before`). */
export const wroteBefore = (version: RowVersion | undefined): Before =>
  version?.origin === "assistant" ? { wrote: version.stamp } : {};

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
  if (!deck) return { record: null, kept: 0, gone: 0, deck: "gone" };
  const held = (await storedNotes(tx)).filter((note) => note.deckId === deck.id);
  const live = new Map(held.map((note) => [note.id, note]));
  const versions = await noteVersions(tx, deck.id);
  const taken = new Set((await allNoteIds(tx)).keys());
  const write = weighed(assistant);
  const added: string[] = [];
  const rewritten: ChangedCards["rewritten"][number][] = [];
  const removed: ChangedCards["removed"][number][] = [];
  let kept = 0;
  let gone = 0;
  let next = held.reduce((max, note) => Math.max(max, note.position), -1) + 1;
  /** A version that counts from after the change stands; it is the student's to hear of only when they wrote it. */
  const stands = (id: string) => {
    const version = versions.get(id);
    if (!version || version.from <= assistant.at) return false;
    if (version.origin === "student") kept += 1;
    return true;
  };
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
    if (sameText(before, after) || stands(id)) continue;
    if (await putNote(tx, after, at, write)) rewritten.push({ note: before, ...wroteBefore(versions.get(id)) });
  }
  for (const id of change.remove) {
    if (!live.has(id)) gone += 1;
    else if (!stands(id)) {
      await deleteNote(tx, id, at, write);
      removed.push({ id, ...wroteBefore(versions.get(id)) });
    }
  }
  const moduleCode = change.module !== undefined && knows(change.module) ? change.module : deck.moduleCode;
  const named = { ...deck, title: change.title ?? deck.title, moduleCode };
  const renames = named.title !== deck.title || named.moduleCode !== deck.moduleCode;
  const moved = renames && (await putDeck(tx, named, position, at, write));
  const deckKept = renames && !moved && (await deckVersion(tx, deck.id))?.origin === "student";
  const outcome = { kept, gone, ...(deckKept ? { deck: "kept" as const } : {}) };
  if (!added.length && !rewritten.length && !removed.length && !moved) return { record: null, ...outcome };
  const left = moved ? named : deck;
  const names = { title: left.title, moduleCode: left.moduleCode };
  const before = moved ? { deckBefore: { title: deck.title, moduleCode: deck.moduleCode } } : {};
  return {
    record: { deckId: deck.id, ...names, added, rewritten, removed, ...before, at: at.at, by: at.by },
    ...outcome,
  };
}
