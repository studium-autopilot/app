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
import { shownArrivals, type DeckArrival } from "../../state/deckArrivals";
import { removeDeck } from "../cardActions";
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

/** Rückgängig: each deck the line shows that is still there goes, with its notes; the records go too. Resolves how many decks went. */
export async function undoDeckArrivals(rt: Runtime): Promise<number> {
  const shown = shownArrivals(rt.device.deckArrivals, rt.deps.clock.now());
  let removed = 0;
  for (const arrival of shown) {
    if (arrival.deckId === null || !rt.learning.decks.some((deck) => deck.id === arrival.deckId)) continue;
    await removeDeck(rt, arrival.deckId);
    removed += 1;
  }
  await dismissDeckArrivals(rt);
  return removed;
}

/** OK: the records shown go; the decks stay. */
export async function dismissDeckArrivals(rt: Runtime): Promise<void> {
  const now = rt.deps.clock.now();
  const deckArrivals = await rt.db.transaction(async (tx) => {
    const all = await records(tx);
    const ids = new Set(shownArrivals(all, now).map((one) => one.id));
    const left = all.filter((one) => !ids.has(one.id));
    await saveDeviceValues(tx, { deckArrivals: left });
    return left;
  });
  rt.device = { ...rt.device, deckArrivals };
}
