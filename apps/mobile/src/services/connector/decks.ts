/**
 * A deck an AI assistant sent (docs/connector.md › Inbox), on this device: fetched from the server and opened with K, held in
 * memory only (`Runtime.sentDecks`), and deleted on the server once the student took it (`services/sentDecks.ts`) or discarded it.
 * A deck is done before its `DELETE` goes (`decksDone`, stored), so one whose `DELETE` waits (offline) is never offered, nor
 * imported, twice. Nothing about a deck goes to a notification or the lock screen.
 */
import { openDeck, type DeckPayload, type SentDeckEntry } from "@studium-autopilot/connector/client";
import type { ConnectorValues } from "../../data/deviceRepo";
import type { Runtime } from "../runtime";
import { clientOf, doneFromNow, forgetLink, keychainOf, setConnector } from "./common";
import { refreshConnections } from "./link";

/**
 * A deck fetched: opened, or `broken` when it didn't open with this device's K (changed bytes, another key, a payload the reader
 * refuses) or the server's answer couldn't be read (a blob over the cap, bad base64): asking again would bring the same bytes.
 */
export type HeldDeck = { kind: "open"; deck: DeckPayload } | { kind: "broken" };

/**
 * How long after the server's last word Karteikarten asks it for a deck when it gets focus (the foreground asks after an hour). A
 * minute, as the server's heartbeat: with 5, a deck sent just after an upload stayed hidden while the student looked for it.
 */
export const DECK_CHECK_AFTER_MS = 60_000;

/** The decks to offer: listed by the server and neither taken nor discarded. */
export const offeredDecks = (values: Pick<ConnectorValues, "decks" | "decksDone">): SentDeckEntry[] =>
  values.decks.filter((deck) => !values.decksDone.includes(deck.id));

const withoutHeld = (rt: Runtime, ids: ReadonlySet<string>) => {
  if ([...ids].some((id) => rt.sentDecks.has(id))) rt.sentDecks = new Map([...rt.sentDecks].filter(([id]) => !ids.has(id)));
};

/**
 * Karteikarten got focus, or the deck's sheet opened: the server is asked when its last word is a minute old, a `DELETE` that
 * waited is tried again, and each deck offered that isn't held yet is fetched and opened.
 */
export async function checkDecks(rt: Runtime): Promise<void> {
  if (!rt.connectorLinked) return;
  const last = rt.device.connector.contactAt;
  if (last === null || rt.deps.clock.now() - last >= DECK_CHECK_AFTER_MS) await refreshConnections(rt);
  await settleDecks(rt);
  for (const entry of offeredDecks(rt.device.connector)) if (!rt.sentDecks.has(entry.id)) await fetchDeck(rt, entry.id);
}

/** Without an answer (offline, a server error) nothing is held, and the next look asks again; a deck the server no longer has goes. */
export async function fetchDeck(rt: Runtime, id: string): Promise<void> {
  const client = clientOf(rt);
  const open = rt.deps.connector?.open;
  const link = await keychainOf(rt).link();
  if (!client || !open || !link) return;
  const answer = await client.deck(link, id);
  if (answer.kind === "gone") return forgetLink(rt);
  const unreadable = answer.kind === "refused" && answer.error === "unreadable";
  if (answer.kind !== "ok" && !unreadable) return;
  if (answer.kind === "ok" && answer.value === null) return setConnector(rt, { decks: rt.device.connector.decks.filter((deck) => deck.id !== id) });
  let held: HeldDeck = { kind: "broken" };
  try {
    const sent = answer.kind === "ok" ? answer.value : null;
    const opened = sent?.id === id ? await openDeck(open, link.key, link.linkId, id, sent.sealed) : null;
    if (opened?.kind === "ok") held = { kind: "open", deck: opened.deck };
  } catch (error) {
    rt.deps.onError?.(error, "connector");
  }
  // Taken, discarded or ended meanwhile: not held again.
  if (offeredDecks(rt.device.connector).some((deck) => deck.id === id)) rt.sentDecks = new Map([...rt.sentDecks, [id, held]]);
}

/**
 * Taken or discarded: done (stored, unless taking stored it with the new deck already), out of memory, then deleted on the server.
 * Without an answer the `DELETE` is tried again while a listing names the deck (`settleDecks`); a 404 is done too.
 */
export async function finishDeck(rt: Runtime, id: string): Promise<void> {
  const { decksDone } = rt.device.connector;
  if (!decksDone.includes(id)) {
    doneFromNow(rt, id);
    await setConnector(rt, { decksDone: [...decksDone, id] });
  }
  withoutHeld(rt, new Set([id]));
  await deleteOnServer(rt, id);
}

/** The `DELETE`s that waited: each deck done that the last listing still names. */
export async function settleDecks(rt: Runtime): Promise<void> {
  const { decks, decksDone } = rt.device.connector;
  for (const id of decksDone) if (decks.some((deck) => deck.id === id)) await deleteOnServer(rt, id);
}

async function deleteOnServer(rt: Runtime, id: string): Promise<void> {
  const client = clientOf(rt);
  const link = rt.connectorLinked ? await keychainOf(rt).link() : null;
  if (!client || !link) return;
  const answer = await client.deleteDeck(link, id);
  if (answer.kind === "gone") return forgetLink(rt);
  // The id stays done until a listing asked for after it was done no longer names it (`heard`): one asked before may still list it.
  if (answer.kind === "ok") await setConnector(rt, { decks: rt.device.connector.decks.filter((deck) => deck.id !== id) });
}
