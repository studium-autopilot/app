/**
 * A deck an AI assistant sent, taken or discarded (docs/learning.md › Sent decks, K10). Below consent 4 only the student takes it
 * ("Übernehmen"); from 4 on the app takes it on its own and records that for the line atop Karteikarten
 * (`connector/deckArrivals.ts`). Taking makes a new deck with every note under a fresh id (`planImport` with no existing notes), so a stranger's deck can neither update
 * nor remove a note the student has; the deck, its notes and the deck's id as done are one transaction, so a kill keeps all or
 * none and the deck is never taken twice. "Verwerfen" only marks it done. Either way the server deletes it next (`finishDeck`).
 */
import { deckNotes, type DeckPayload } from "@studium-autopilot/connector/client";
import { newNoteId, planImport, type Deck, type DeckId, type ModuleCode } from "@studium-autopilot/core";
import { loadDeviceValue, NO_CONNECTOR, saveDeviceValues, type ConnectorValues } from "../data/deviceRepo";
import { allNoteIds, putDeck, putNote, storedDecks, type StoredNote } from "../data/learningRepo";
import { shownArrivals, type DeckArrival } from "../state/deckArrivals";
import { doneFromNow, setConnector } from "./connector/common";
import { finishDeck, offeredDecks } from "./connector/decks";
import { randomId } from "./randomId";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";

/**
 * "Übernehmen": the deck held in memory becomes a new deck; `moduleCode` is the deck's own module when the student has it (the
 * sheet shows „ohne Modul“ otherwise), anything else is ignored. Null when there is nothing to take: not offered (done, ended, gone),
 * not opened, or being taken already (a second tap). `arrived`: taken on its own, so its record for the line goes into the same
 * transaction.
 */
export async function takeSentDeck(
  rt: Runtime,
  id: string,
  moduleCode: ModuleCode | null,
  arrived?: Omit<DeckArrival, "deckId">,
): Promise<DeckId | null> {
  const held = rt.connector.sentDecks.get(id);
  if (
    held?.kind !== "open" ||
    rt.connector.decksTaking.has(id) ||
    !offeredDecks(rt.device.connector).some((deck) => deck.id === id)
  )
    return null;
  // Claimed before the first await: a second Übernehmen meanwhile finds it taken.
  rt.connector.decksTaking = new Set([...rt.connector.decksTaking, id]);
  try {
    return await take(rt, id, held.deck, moduleCode, arrived);
  } finally {
    rt.connector.decksTaking = new Set([...rt.connector.decksTaking].filter((taking) => taking !== id));
  }
}

/** The sent deck as a new deck of the student's: its id and its notes' ids new among `decks` and `taken` as the caller read them. */
function newDeck(
  random: () => number,
  sent: DeckPayload,
  moduleCode: ModuleCode | null,
  decks: readonly Deck[],
  taken: ReadonlyMap<string, string>,
) {
  const issued = new Set<string>();
  const newId = () => {
    const noteId = newNoteId(random, (candidate) => taken.has(candidate) || issued.has(candidate));
    issued.add(noteId);
    return noteId;
  };
  const drafts = planImport(
    [],
    deckNotes(sent).map((note) => ({ ...note, id: null })),
    newId,
  ).add;
  const deckIds = new Set(decks.map((deck) => deck.id));
  let deckId = `deck-${randomId(random)}`;
  while (deckIds.has(deckId)) deckId = `deck-${randomId(random)}`;
  const deck: Deck = {
    id: deckId,
    moduleCode: moduleCode !== null && moduleCode === sent.module ? moduleCode : null,
    title: sent.title,
    paused: false,
  };
  const notes: StoredNote[] = drafts.map((draft) => ({ ...draft, deckId }));
  return { deck, notes };
}

async function take(
  rt: Runtime,
  id: string,
  sent: DeckPayload,
  moduleCode: ModuleCode | null,
  arrived?: Omit<DeckArrival, "deckId">,
): Promise<DeckId> {
  // Done in memory from the moment the transaction queues, and written by it onto the value as stored then: the database runs
  // writes in the order they start, so one that starts meanwhile (a listing heard) lands after the commit and keeps the id done,
  // and nothing read before is written back after.
  const done = (held: ConnectorValues): ConnectorValues => ({
    ...held,
    decksDone: [...held.decksDone.filter((other) => other !== id), id],
  });
  rt.device = { ...rt.device, connector: done(rt.device.connector) };
  doneFromNow(rt, id);
  const { random } = rt.deps;
  const now = rt.deps.clock.now();
  let made: ReturnType<typeof newDeck> & { deckArrivals: readonly DeckArrival[] | null };
  try {
    made = await writeRows(rt, async (tx, at) => {
      const decks = await storedDecks(tx);
      const deck = newDeck(random, sent, moduleCode, decks, await allNoteIds(tx));
      await putDeck(tx, deck.deck, decks.length, at);
      for (const note of deck.notes) await putNote(tx, note, at);
      const connector = done({ ...NO_CONNECTOR, ...(await loadDeviceValue(tx, "connector", NO_CONNECTOR)) });
      if (!arrived) {
        await saveDeviceValues(tx, { connector });
        return { ...deck, deckArrivals: null };
      }
      const kept = await loadDeviceValue(tx, "deckArrivals", [] as readonly DeckArrival[]);
      const deckArrivals = shownArrivals([{ ...arrived, deckId: deck.deck.id }, ...kept], now);
      await saveDeviceValues(tx, { connector, deckArrivals });
      return { ...deck, deckArrivals };
    });
  } catch (error) {
    // Rolled back: offered again, written after any write that queued meanwhile. Should the app die before this release write
    // lands while another write stored the done mark meanwhile, the deck is lost (not offered, its DELETE sent), never doubled.
    await setConnector(rt, { decksDone: rt.device.connector.decksDone.filter((other) => other !== id) }).catch(
      () => undefined,
    );
    throw error;
  }
  rt.learning = {
    ...rt.learning,
    decks: [...rt.learning.decks, made.deck],
    notes: [...rt.learning.notes, ...made.notes],
  };
  if (made.deckArrivals) rt.device = { ...rt.device, deckArrivals: made.deckArrivals };
  // Taken is taken: a `DELETE` that fails here waits (`settleDecks`).
  await finishDeck(rt, id).catch((error: unknown) => rt.deps.onError?.(error, "connector"));
  return made.deck.id;
}

/** "Verwerfen": done, deleted on the server; also for a deck that didn't open. */
export async function discardSentDeck(rt: Runtime, id: string): Promise<void> {
  if (rt.device.connector.decks.some((deck) => deck.id === id)) await finishDeck(rt, id);
}
