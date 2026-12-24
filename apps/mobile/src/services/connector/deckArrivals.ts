/**
 * Decks an AI assistant sent, added on their own (consent 4, Philip 25.11.2026: a deck shouldn't wait for Übernehmen): after every
 * listing heard (an upload, a heartbeat, the check-in, Karteikarten's look, background included), each deck listed from a
 * connection the student confirmed is fetched, opened with K and taken as a new deck (`services/sentDecks.ts#takeSentDeck`, with
 * fresh note ids, so it never touches the student's own cards), with a record for the line atop Karteikarten in the same
 * transaction; then deleted on the server. A deck that doesn't open is discarded and the line says so. Without an answer
 * (offline, a server error) nothing happens and the next listing tries again. Exactly once, as Übernehmen: the deck's id is done
 * from the moment its transaction queues (`decksDone`). One pass at a time (`Runtime.decksArriving`). Below consent 4 a deck waits
 * for Übernehmen as before. Nothing about a deck goes to a notification or the lock screen.
 */
import { deckNotes } from "@studium-autopilot/connector/client";
import { cardsOfNote, catalogModule } from "@studium-autopilot/core";
import { loadDeviceValue, saveDeviceValues } from "../../data/deviceRepo";
import { storedDecks, storedNotes } from "../../data/learningRepo";
import { shownArrivals, type ArrivalsQuestion, type ArrivalsUndo, type DeckArrival } from "../../state/deckArrivals";
import { deleteDeckWithNotes } from "../deckDeletes";
import { deckUse, type DeckUse } from "../deckUse";
import { writeRows } from "../rowWrite";
import type { Runtime } from "../runtime";
import { takeSentDeck } from "../sentDecks";
import { sawArrivingDecks } from "./common";
import { fetchDeck, finishDeck, offeredDecks, settleDecks } from "./decks";

const records = (db: Runtime["db"]) => loadDeviceValue(db, "deckArrivals", [] as readonly DeckArrival[]);

/** Adds what waits; resolves true when a deck was added. Never rejects. */
export function arriveDecks(rt: Runtime): Promise<boolean> {
  if (rt.connector.decksArriving) return rt.connector.decksArriving;
  const run = arriveWaiting(rt)
    .catch((error: unknown) => {
      rt.deps.onError?.(error, "connector");
      return false;
    })
    .finally(() => {
      rt.connector.decksArriving = null;
    });
  rt.connector.decksArriving = run;
  return run;
}

async function arriveWaiting(rt: Runtime): Promise<boolean> {
  if (!rt.connector.linked || !sawArrivingDecks(rt)) return false;
  await settleDecks(rt);
  let added = false;
  for (const entry of offeredDecks(rt.device.connector)) {
    // The server lists only decks of confirmed connections; the app checks again, as for plan changes.
    const connection = rt.device.connector.connections.find((one) => one.id === entry.connection);
    if (!connection || connection.new || connection.ended !== null || !rt.connector.linked) continue;
    if (!rt.connector.sentDecks.has(entry.id)) await fetchDeck(rt, entry.id);
    const held = rt.connector.sentDecks.get(entry.id);
    if (!held) continue;
    const base = {
      id: entry.id,
      from: { client: connection.client, kind: connection.kind },
      sent: entry.sent,
      arrivedAt: rt.deps.clock.now(),
    };
    if (held.kind === "broken") {
      await record(rt, { ...base, deckId: null, title: null, cards: 0 });
      await finishDeck(rt, entry.id);
      continue;
    }
    const { deck } = held;
    const moduleCode = deck.module !== null && catalogModule(rt.catalog, deck.module) ? deck.module : null;
    // Counted as the deck's row and the sheet count them (`deckView.ts`).
    const cards = deckNotes(deck).reduce(
      (sum, note) => sum + cardsOfNote({ id: "", kind: note.kind, front: note.front }).length,
      0,
    );
    added = (await takeSentDeck(rt, entry.id, moduleCode, { ...base, title: deck.title, cards })) !== null || added;
  }
  return added;
}

async function record(rt: Runtime, arrival: DeckArrival): Promise<void> {
  const deckArrivals = await rt.db.transaction(async (tx) => {
    const next = shownArrivals([arrival, ...(await records(tx))], rt.deps.clock.now());
    await saveDeviceValues(tx, { deckArrivals: next });
    return next;
  });
  rt.device = { ...rt.device, deckArrivals };
}

/** The records the line shows now, read before a transaction waits its turn. */
const shownNow = (rt: Runtime, now: number): ReadonlySet<string> =>
  new Set(shownArrivals(rt.device.deckArrivals, now).map((one) => one.id));

/**
 * Rückgängig: each deck the line shows that is still there goes, with its notes, and the records go too, in one transaction: a kill
 * keeps all of it or none. Only the decks shown at the tap go: one whose arrival commits before this transaction runs stays, with
 * its record. When the student learnt with one of the decks or changed it, nothing goes until they `agreed`; then the decks they
 * were asked about do.
 */
export async function undoDeckArrivals(rt: Runtime, agreed?: ArrivalsQuestion): Promise<ArrivalsUndo> {
  const now = rt.deps.clock.now();
  const asked = agreed ? new Set(agreed.ids) : shownNow(rt, now);
  const done = await writeRows(rt, async (tx, at) => {
    const all = await records(tx);
    const shown = shownArrivals(all, now).filter((one) => asked.has(one.id));
    const arrived = new Map(shown.flatMap((one) => (one.deckId === null ? [] : [[one.deckId, one.at] as const])));
    const decks = (await storedDecks(tx)).filter((deck) => arrived.has(deck.id));
    const notes = await storedNotes(tx);
    const ids = shown.map((one) => one.id);
    if (!agreed) {
      const use = await deckUse(tx, arrived, notes);
      const count = (key: keyof DeckUse) => decks.filter((deck) => use.get(deck.id)?.[key]).length;
      const [learnt, changed] = [count("learnt"), count("changed")];
      const title = decks.length === 1 ? (decks[0]?.title ?? null) : null;
      if (learnt || changed)
        return { kind: "ask" as const, question: { ids, decks: decks.length, title, learnt, changed } };
    }
    for (const deck of decks) await deleteDeckWithNotes(tx, at, deck.id, notes);
    const deckArrivals = all.filter((one) => !ids.includes(one.id));
    await saveDeviceValues(tx, { deckArrivals });
    return { kind: "done" as const, removed: new Set(decks.map((deck) => deck.id)), deckArrivals };
  });
  if (done.kind === "ask") return done;
  const { removed, deckArrivals } = done;
  rt.learning = {
    ...rt.learning,
    decks: rt.learning.decks.filter((deck) => !removed.has(deck.id)),
    notes: rt.learning.notes.filter((note) => !removed.has(note.deckId)),
  };
  rt.device = { ...rt.device, deckArrivals };
  return { kind: "done", removed: removed.size };
}

/** OK: the records shown at the tap go; the decks stay. */
export async function dismissDeckArrivals(rt: Runtime): Promise<void> {
  const ids = shownNow(rt, rt.deps.clock.now());
  const deckArrivals = await rt.db.transaction(async (tx) => {
    const left = (await records(tx)).filter((one) => !ids.has(one.id));
    await saveDeviceValues(tx, { deckArrivals: left });
    return left;
  });
  rt.device = { ...rt.device, deckArrivals };
}
