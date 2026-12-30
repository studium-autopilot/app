/**
 * What the connector's services share: the client for the server, the device values, and forgetting a link the server no longer
 * has (deleted there, or by its janitor after 30 days without a word from the app).
 */
import {
  createLinkClient,
  type Call,
  type Connection,
  type LinkClient,
  type PlanEntry,
  type SentDeckEntry,
} from "@studium-autopilot/connector/client";
import { NO_CONNECTOR, type ConnectorProblem, type ConnectorValues } from "../../data/deviceRepo";
import { setDevice, type Runtime } from "../runtime";
import {
  ARRIVING_DECKS_CONSENT_VERSION,
  CARDS_CONSENT_VERSION,
  CHAPTER_LISTS_CONSENT_VERSION,
  DECK_DELETE_CONSENT_VERSION,
  DECKS_CONSENT_VERSION,
  PLAN_CONSENT_VERSION,
  TEXT_CONSENT_VERSION,
} from "./deps";
import { connectorKeychain, type ConnectorKeychain } from "./keychain";

export const keychainOf = (rt: Runtime): ConnectorKeychain => connectorKeychain(rt.deps.secrets);

/**
 * The student saw what consent version 2 added, when linking or in the one-time notice after: that the assistant reads each deck's
 * statistics and can send decks. Until then the app neither uploads the statistics (`agentCards`) nor announces decks.
 */
export const sawDecks = (rt: Runtime) => (rt.device.connector.consentVersion ?? 0) >= DECKS_CONSENT_VERSION;

/**
 * The student saw what consent version 3 added: the plan's chapters, ticks and „Alles verstanden nach“ the assistant reads, and
 * that it can change them. Until then the app neither uploads them (`agentInput.ts#agentPlan`) nor announces plan changes.
 */
export const sawPlan = (rt: Runtime) => (rt.device.connector.consentVersion ?? 0) >= PLAN_CONSENT_VERSION;

/** The student saw what consent version 4 says: a sent deck comes in on its own. Until then it waits for Übernehmen. */
export const sawArrivingDecks = (rt: Runtime) =>
  (rt.device.connector.consentVersion ?? 0) >= ARRIVING_DECKS_CONSENT_VERSION;

/** The student saw what consent version 5 says: the documents' text goes to the assistant too. Until then the app sends none. */
export const sawText = (rt: Runtime) => (rt.device.connector.consentVersion ?? 0) >= TEXT_CONSENT_VERSION;

/**
 * The student saw what consent version 6 says: an assistant can delete decks. Until then the app neither uploads the decks' ids
 * (`agentCards`) nor announces that its plan changes may delete decks.
 */
export const sawDeckDeletes = (rt: Runtime) => (rt.device.connector.consentVersion ?? 0) >= DECK_DELETE_CONSENT_VERSION;

/**
 * The student saw what consent version 8 says: an assistant reads the cards and can change single ones. Until then the app neither
 * uploads the cards (`cardPack.ts`) nor applies a change of them.
 */
export const sawCards = (rt: Runtime) => (rt.device.connector.consentVersion ?? 0) >= CARDS_CONSENT_VERSION;

/**
 * The student saw what consent version 9 says: an assistant can make a missing chapter list. Until then the app neither names the
 * modules without one (`agentPlan`) nor adds a list that was sent.
 */
export const sawChapterLists = (rt: Runtime) =>
  (rt.device.connector.consentVersion ?? 0) >= CHAPTER_LISTS_CONSENT_VERSION;

/**
 * The client, or null where there is no connector (tests, an old binary's web build). Its calls announce that the app shows sent
 * decks and applies plan changes, which may delete decks and change cards, once the student saw the consent say so (true for a
 * link being made, whose consent was just shown in full).
 */
export function clientOf(
  rt: Runtime,
  decks = sawDecks(rt),
  plan = sawPlan(rt),
  deletes = sawDeckDeletes(rt),
  cards = sawCards(rt),
): LinkClient | null {
  const deps = rt.deps.connector;
  return deps ? createLinkClient(deps.origin, deps.http, decks, plan, deletes, cards) : null;
}

export const setConnector = (rt: Runtime, patch: Partial<ConnectorValues>) =>
  setDevice(rt, "connector", { ...rt.device.connector, ...patch });

/**
 * Whether the link a piece of work started with is still this device's: none forgotten ("Alle trennen und löschen", gone on the
 * server) or made anew since (`consentedAt` is each link's own). Work that awaited the network checks it before it writes.
 */
export function sameLink(rt: Runtime): () => boolean {
  const consentedAt = rt.device.connector.consentedAt;
  return () => rt.connector.linked && rt.device.connector.consentedAt === consentedAt;
}

/** A wait for the server's minute (`send.ts#sendWhenSpaced`); one at a time. */
export interface SpacedWait {
  cancel(): void;
}

const spacedWaits = new WeakMap<Runtime, SpacedWait>();

/** Holds `wait` as the one running; false when another runs. */
export function holdSpaced(rt: Runtime, wait: SpacedWait): boolean {
  if (spacedWaits.has(rt)) return false;
  spacedWaits.set(rt, wait);
  return true;
}

/** `wait` ended on its own. */
export function releaseSpaced(rt: Runtime, wait: SpacedWait): void {
  if (spacedWaits.get(rt) === wait) spacedWaits.delete(rt);
}

/** The link went or the app closes: a wait for the server's minute ends without an upload. */
export function cancelSpaced(rt: Runtime): void {
  const wait = spacedWaits.get(rt);
  spacedWaits.delete(rt);
  wait?.cancel();
}

/** What the Lernplan waits for from the link's assistant: with the link gone nobody answers, and a new link wasn't asked. */
export async function dropHandoff(rt: Runtime): Promise<void> {
  if (rt.device.planHandoff) await setDevice(rt, "planHandoff", null);
}

/** The link is gone on the server: its secrets and everything the app kept about it go too, a deck held in memory included. */
export async function forgetLink(rt: Runtime): Promise<void> {
  cancelSpaced(rt);
  await keychainOf(rt).dropLink();
  rt.connector.linked = false;
  rt.connector.sentDecks = new Map();
  rt.connector.doneAt = new Map();
  await setDevice(rt, "connector", NO_CONNECTOR);
  await dropHandoff(rt);
}

/** Problems of the snapshot itself, which only an upload the server took ends (`afterUpload`), not any other answer. */
const SNAPSHOT_PROBLEMS: ReadonlySet<ConnectorProblem | null> = new Set<ConnectorProblem>(["too-large", "app"]);

/** What every answer that lists the connections carries: they and their places, and the deck and plan changes waiting from confirmed ones. */
export interface Listing {
  connections: readonly Connection[];
  maxConnections: number;
  decks: readonly SentDeckEntry[];
  plan: readonly PlanEntry[];
}

/** A listing is asked for (`GET /v1/link`, an upload, a heartbeat): its number, taken before the request leaves. */
export const listingSent = (rt: Runtime): number => (rt.connector.listingsSent += 1);

/** The deck is taken or discarded, or the plan change applied, from now on: no listing asked for until now can drop its done id (`heard`). */
export function doneFromNow(rt: Runtime, id: string): void {
  rt.connector.doneAt = new Map([...rt.connector.doneAt, [id, rt.connector.listingsSent]]);
}

/**
 * The done ids a listing to the request numbered `sent` leaves: one it still names, and one done after the request left (`doneAt`),
 * which an answer from before can't speak for. The rest are gone on the server for good.
 */
export const keptDone = (
  done: readonly string[],
  listed: ReadonlySet<string>,
  sent: number,
  doneAt: ReadonlyMap<string, number>,
): string[] => done.filter((id) => listed.has(id) || sent <= (doneAt.get(id) ?? 0));

/**
 * An answer that lists the connections, to the listing request numbered `sent` (`listingSent`): they, the deck, the plan changes
 * and the time of the contact are kept, and a problem reaching the server is over. A deck the student took or discarded stays done while a
 * listing names it (its `DELETE` hasn't reached the server, or the answer left before it did), and whatever a listing asked for
 * before the deck was done says: answers can cross, so any number of them, made before the deck came or before its `DELETE`,
 * may arrive after it. Only a listing asked for after the deck was done that doesn't name it shows it gone on the server, for
 * good (a deck id never comes back); then the id goes. A deck done in an earlier run counts as done before every listing of this
 * one: no answer outlives the run that asked for it. A confirmed `DELETE` drops the deck from `decks` itself; a deck no longer
 * listed leaves memory too. A plan change applied keeps its done id the same way (`planDone`).
 */
export const heard = (rt: Runtime, listing: Listing, sent: number, patch: Partial<ConnectorValues> = {}) => {
  const { problem, decksDone, planDone } = rt.device.connector;
  const listed = new Set(listing.decks.map((deck) => deck.id));
  const planned = new Set(listing.plan.map((entry) => entry.id));
  if ([...rt.connector.sentDecks.keys()].some((id) => !listed.has(id)))
    rt.connector.sentDecks = new Map([...rt.connector.sentDecks].filter(([id]) => listed.has(id)));
  return setConnector(rt, {
    problem: SNAPSHOT_PROBLEMS.has(problem) ? problem : null,
    ...patch,
    connections: listing.connections,
    maxConnections: listing.maxConnections,
    decks: listing.decks,
    decksDone: keptDone(decksDone, listed, sent, rt.connector.doneAt),
    plan: listing.plan,
    planDone: keptDone(planDone, planned, sent, rt.connector.doneAt),
    contactAt: rt.deps.clock.now(),
  });
};

/** A failed call's problem for the Daten line; `gone` and a limit are handled where they happen. */
export const problemOf = (call: Call<unknown>): ConnectorValues["problem"] =>
  call.kind === "offline" ? "offline" : call.kind === "refused" && call.status === 413 ? "too-large" : "server";

/** Deletes a waiting inbox entry on the server (deck or plan change) and drops it from its list when confirmed. */
export async function deleteInboxEntry(
  rt: Runtime,
  id: string,
  field: "decks" | "plan",
  call: (
    client: LinkClient,
    link: NonNullable<Awaited<ReturnType<ConnectorKeychain["link"]>>>,
    id: string,
  ) => Promise<Call<unknown>>,
): Promise<void> {
  const client = clientOf(rt);
  const link = rt.connector.linked ? await keychainOf(rt).link() : null;
  if (!client || !link) return;
  const answer = await call(client, link, id);
  if (answer.kind === "gone") return forgetLink(rt);
  // The id stays done until a listing asked for after it was done no longer names it (`heard`).
  if (answer.kind === "ok")
    await setConnector(rt, { [field]: rt.device.connector[field].filter((entry) => entry.id !== id) });
}
