/** Test support: one device with a small deck, for what an assistant changes in cards and Rückgängig (`cardChanges.ts`, `cardUndo.ts`). */
import type { CardsChange } from "@studium-autopilot/connector/client";
import { publishedCalendar } from "@studium-autopilot/core";
import { storedDecks, storedNotes } from "../../data/learningRepo";
import type { ChangedCards, DeletedDeck } from "../../state/assistantChanges";
import { addDeck, addNote } from "../cardActions";
import { applyCards } from "../cardChanges";
import { undoCards } from "../cardUndo";
import { deleteNamedDecks, restoreDecks } from "../deckDeletes";
import { openRuntime } from "../openRuntime";
import { writeRows } from "../rowWrite";
import type { Runtime } from "../runtime";
import { closeRuntime } from "../sync/testing/hookedRuntime";
import { createTestEnvironment } from "./nodeDeps";

export const NOON = Date.UTC(2026, 10, 16, 11, 0);
export const MINUTE = 60_000;

const runtimes: Runtime[] = [];
/** For each test file's `afterEach`. */
export async function closeDevices(): Promise<void> {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
}

/** A deck „Mathe“ with the cards A, B and C, written a minute before noon, then the clock at noon. */
export async function mathe() {
  let now = NOON - MINUTE;
  const rt = await openRuntime(
    createTestEnvironment().deps({ now: () => now }),
    publishedCalendar(),
    () => undefined,
    () => undefined,
  );
  runtimes.push(rt);
  const deck = await addDeck(rt, { title: "Mathe", moduleCode: null });
  for (const front of ["A", "B", "C"]) await addNote(rt, deck, { kind: "basic", front, back: front.toLowerCase() });
  now = NOON;
  const notes = async () => (await storedNotes(rt.db)).filter((note) => note.deckId === deck);
  const id = async (front: string) => (await notes()).find((note) => note.front === front)?.id as string;
  const change = (more: Partial<CardsChange>): CardsChange => ({ deck, chapters: [], notes: [], remove: [], ...more });
  return {
    rt,
    deck,
    id,
    change,
    later: (ms = MINUTE) => void (now += ms),
    /** Each card's front and back, in the deck's order. */
    cards: async () => (await notes()).map((note) => `${note.front}=${note.back}`),
    deckNow: async () => (await storedDecks(rt.db)).find((one) => one.id === deck),
    apply: (cards: CardsChange, sent = now) =>
      writeRows(rt, (tx, at) =>
        applyCards(tx, at, cards, {
          assistant: { origin: "assistant", at: Math.min(sent, at.at) },
          random: rt.deps.random,
          knows: (code) => code === "S100",
        }),
      ),
    /** The assistant deletes the deck. */
    drop: async (sent = now) =>
      (await writeRows(rt, (tx, at) => deleteNamedDecks(tx, at, [deck], { origin: "assistant", at: sent }))).deleted,
    /** Rückgängig for `changes`, newest first, after the decks of `decks` came back. */
    undo: (changes: readonly ChangedCards[], decks: readonly DeletedDeck[] = []) =>
      writeRows(rt, async (tx, at) => undoCards(tx, at, changes, (await restoreDecks(tx, at, decks)).notes)),
  };
}

export type Applied = Awaited<ReturnType<Awaited<ReturnType<typeof mathe>>["apply"]>>;
export const recordOf = (applied: Applied) => applied.record as ChangedCards;
