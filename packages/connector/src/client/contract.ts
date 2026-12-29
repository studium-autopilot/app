/**
 * The app's side of `/v1/*` (docs/connector.md): what each answer holds, read strictly, since it comes over the
 * network: connections, the deck and the Lernplan changes waiting. Times are ms. Shared with the server where both must agree
 * byte for byte: the client data an App Attest attestation for a new link is made over.
 */
import { fromBase64url } from "../bytes";
import { MAX_SEALED_DECK_BYTES } from "../inbox/deckBlob";
import type { ClientKind } from "../store";

/**
 * The sealed snapshot: version byte, IV, at least one byte, tag; at most 64 KB. The demo student seals to 10 KB; the plan's
 * worst case of 150 KB of JSON with every string drawn from real course text to 33 KB (docs/connector.md › Limits).
 */
export const MAX_SNAPSHOT_BYTES = 65_536;

/**
 * The header with which the app announces that it shows decks an assistant sends (`1`), on every call once its student saw the
 * consent that says so; the server keeps it for the link (`LinkRecord.decks`) and lists `send_flashcards` only then. 1.0.0 never
 * sends it.
 */
export const DECKS_HEADER = "studium-autopilot-decks";

/**
 * The header with which the app announces that it applies Lernplan changes an assistant sends (`1`), on every call once its
 * student saw the consent that says so (consent 3, which includes decks'); the server keeps it for the link (`LinkRecord.plan`)
 * and lists `update_study_plan` only then. Apps before it never send it.
 */
export const PLAN_HEADER = "studium-autopilot-plan";

/**
 * The header with which the app announces, beside `PLAN_HEADER`, that the plan changes it applies may also delete decks (`1`), once
 * its student saw the consent that says so (consent 6); only then does the server list `delete_flashcards`. A header of its own,
 * not another value of `PLAN_HEADER`: a Worker that doesn't know it reads the plan as before, so a rollback keeps the Lernplan.
 */
export const DECK_DELETES_HEADER = "studium-autopilot-deck-deletes";

/**
 * The header with which the app announces, beside the two above, that it uploads its flashcards' text and stats and applies new
 * decks and card changes that travel as plan changes, up to `CARD_QUEUE` of them (`1`), once its student saw the consent that says
 * so (consent 8). Only then does the server list `flashcards` and `update_flashcards`, take the card pack, and queue more than
 * `PLAN_QUEUE`: an app before it reads a longer list, or a change it doesn't know, as a broken answer.
 */
export const CARDS_HEADER = "studium-autopilot-cards";

/**
 * The header with which the app announces, beside the three above, that its snapshot carries the student's own pages and that the
 * changes it applies may save one or add entries to it (`1`), once its student saw the consent that says so (consent 9). Only then
 * does the server list `pages`, `save_page` and `add_page_entries`.
 */
export const PAGES_HEADER = "studium-autopilot-pages";

/**
 * The card pack's place (docs/connector.md): `PUT` with the pack as the body (at most `MAX_CARD_PACK_BYTES`, its `content-length`
 * given), `DELETE` to take it away. 503 `cards_off` where the server keeps none.
 */
export const CARDS_PATH = "/v1/cards";

/**
 * The text pack's place (docs/connector.md): `PUT` with the pack as the body (at most `MAX_TEXT_PACK_BYTES`, its
 * `content-length` given), `DELETE` to take it away. 503 `text_off` where the server keeps no text.
 */
export const TEXT_PATH = "/v1/text";

/**
 * The header with which the app announces that it answers file requests (`1`), on every call once its student saw the consent
 * that says so (docs/connector.md › Files). It registers how it is woken (`PUT /v1/files/device`, which needs the header); a call
 * without it from a registered link ends the registration, so a build without files installed over one with them takes none.
 */
export const FILES_HEADER = "studium-autopilot-files";

/**
 * The file requests' place: `GET` lists the waiting ones, `PUT <id>` uploads a file sealed for it (`sealFile`, its
 * `content-length` given), `POST <id>/unavailable` says why it can't, `PUT device` and `DELETE device` register and end how the
 * app is woken. 503 `files_off` where the server keeps no files.
 */
export const FILES_PATH = "/v1/files";

/** A request the device lists: its id, what was asked sealed under K (`openFileRequest`), and until when it may answer (ms). */
export interface ListedFileRequest {
  id: string;
  sealed: Uint8Array;
  expiresAt: number;
}

/** `GET /v1/files`'s requests, or null when the answer isn't that. */
export function fileRequestsOf(body: unknown): ListedFileRequest[] | null {
  const list = typeof body === "object" && body !== null ? (body as { requests?: unknown }).requests : undefined;
  if (!Array.isArray(list)) return null;
  const read = list.map((entry: unknown) => {
    const { id, request, expires } = (typeof entry === "object" && entry !== null ? entry : {}) as Record<
      string,
      unknown
    >;
    const sealed = typeof request === "string" ? fromBase64url(request) : null;
    return typeof id === "string" && sealed !== null && typeof expires === "number"
      ? { id, sealed, expiresAt: expires }
      : null;
  });
  return read.every((entry) => entry !== null) ? (read as ListedFileRequest[]) : null;
}

/** An upload of the text or card pack taken: the server's time of it. */
export function packStoredOf(body: unknown): { at: number } | null {
  const at = typeof body === "object" && body !== null ? (body as { at?: unknown }).at : undefined;
  return typeof at === "number" && Number.isFinite(at) ? { at } : null;
}

export const MAX_PLAN_ENTRIES = 5;
export const MAX_SEALED_PLAN_BYTES = 1_536;
/** One change with cards, sealed: 32,000 bytes of vocabulary seal to about 12 KB. */
export const MAX_SEALED_CHANGE_BYTES = 16_384;

/** What of an assistant's changes may wait for one link: how many, the sealed bytes of each, and of all together. */
export interface QueueCaps {
  entries: number;
  each: number;
  bytes: number;
  /** Whether changes with cards or a new deck may go in, and are listed: an app that doesn't know them applies nothing of one. */
  cards: boolean;
  /** Likewise changes of the student's own pages; never without `cards`. */
  pages?: boolean;
}

/**
 * An app that applies Lernplan changes only (docs/connector.md). 1,536 bytes hold a call of every row of a module at the row cap,
 * which with the app's own ids seals to about 1,220.
 */
export const PLAN_QUEUE: QueueCaps = {
  entries: MAX_PLAN_ENTRIES,
  each: MAX_SEALED_PLAN_BYTES,
  bytes: MAX_SEALED_PLAN_BYTES,
  cards: false,
};

/** An app that takes cards this way too (`CARDS_HEADER`): several decks and changes wait while the phone is in a pocket. */
export const CARD_QUEUE: QueueCaps = { entries: 10, each: MAX_SEALED_CHANGE_BYTES, bytes: 49_152, cards: true };

/** An app that also takes the student's own pages this way (`PAGES_HEADER`). */
export const PAGE_QUEUE: QueueCaps = { ...CARD_QUEUE, pages: true };

export const queueFor = (cards: boolean, pages = false): QueueCaps =>
  cards ? (pages ? PAGE_QUEUE : CARD_QUEUE) : PLAN_QUEUE;

/** The text whose SHA-256 the app attests its new key over: the challenge and the upload secret it is about to send. */
export const linkClientData = (challenge: string, uploadSecret: string): string =>
  `studium-autopilot link v1\n${challenge}\n${uploadSecret}`;

export interface Connection {
  id: string;
  /** What the consent page named: the client's host, or the redirect's for a registered program. */
  client: string;
  kind: ClientKind;
  since: number;
  refreshed: number | null;
  /** Not yet acknowledged by the app ("Warst du das?"). */
  new: boolean;
  /** When it ended before the app acknowledged it: a tombstone. */
  ended: number | null;
}

/** A deck an AI client sent, as the listings name it: the connection is the grant's id (`Connection.id`). */
export interface SentDeckEntry {
  id: string;
  connection: string;
  sent: number;
  /** When the server deletes it unless the app took it before. */
  expires: number;
}

/** `GET /v1/deck/<id>`: the entry and its blob, which `openDeck` opens with K. */
export interface SentDeckBlob extends SentDeckEntry {
  sealed: Uint8Array;
}

/** A Lernplan change an AI client sent, as the listings name it: the same fields as a deck's. */
export type PlanEntry = SentDeckEntry;

/** `GET /v1/plan/<id>`: the entry and its blob, which `openPlanChange` opens with K. */
export interface PlanEntryBlob extends PlanEntry {
  sealed: Uint8Array;
}

export interface PairingCode {
  /** As the student types it: `K7QM-4XPA-9R`. */
  code: string;
  expiresAt: number;
}

/** The places for connections an answer without `max_connections` means: a server from before links had their own. */
export const DEFAULT_MAX_CONNECTIONS = 3;

/** The link's places for connections, from an answer's `max_connections`; absent the default, anything else not what it sends null. */
function maxConnectionsOf(value: unknown): number | null {
  if (value === undefined) return DEFAULT_MAX_CONNECTIONS;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

export interface LinkCreated extends PairingCode {
  linkId: string;
  /** The MCP URL the student adds to their assistant. */
  connectorUrl: string;
  maxConnections: number;
}

export interface LinkState {
  created: number;
  uploaded: number | null;
  checked: number | null;
  /** When the server deletes everything unless the app sends something before. */
  deletedAfter: number;
  connections: readonly Connection[];
  /** The link's places for connections (`maxConnectionsOf`). */
  maxConnections: number;
  decks: readonly SentDeckEntry[];
  /** Oldest first; empty for a link whose app didn't announce `PLAN_HEADER`. */
  plan: readonly PlanEntry[];
}

const KINDS: readonly ClientKind[] = ["web", "local", "registered"];
type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const isText = (value: unknown, max = 512): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max;

function connectionOf(value: unknown): Connection | null {
  if (
    !isObject(value) ||
    !isText(value.id, 64) ||
    !isText(value.client, 260) ||
    !KINDS.includes(value.kind as ClientKind) ||
    !isTime(value.since)
  )
    return null;
  if (value.refreshed !== null && value.refreshed !== undefined && !isTime(value.refreshed)) return null;
  if (value.ended !== undefined && !isTime(value.ended)) return null;
  return {
    id: value.id,
    client: value.client,
    kind: value.kind as ClientKind,
    since: value.since,
    refreshed: isTime(value.refreshed) ? value.refreshed : null,
    new: value.new === true,
    ended: isTime(value.ended) ? value.ended : null,
  };
}

/** The connections of an answer; null when the list or one of them isn't what the server sends. */
export function connectionsOf(value: unknown): Connection[] | null {
  if (!Array.isArray(value) || value.length > 10) return null;
  const list = value.map(connectionOf);
  return list.every((item): item is Connection => item !== null) ? list : null;
}

function deckEntryOf(value: unknown): SentDeckEntry | null {
  if (
    !isObject(value) ||
    !isText(value.id, 64) ||
    !isText(value.connection, 64) ||
    !isTime(value.sent) ||
    !isTime(value.expires)
  )
    return null;
  return { id: value.id, connection: value.connection, sent: value.sent, expires: value.expires };
}

/** The decks of an answer, at most one; absent (a server before the inbox) is none, anything else not what it sends null. */
export function decksOf(value: unknown): SentDeckEntry[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 1) return null;
  const list = value.map(deckEntryOf);
  return list.every((item): item is SentDeckEntry => item !== null) ? list : null;
}

/**
 * The plan changes of an answer, oldest first, at most `CARD_QUEUE.entries`; absent (a server before the plan inbox, or a link that
 * didn't announce it) is none, anything else not what it sends null.
 */
export function planEntriesOf(value: unknown): PlanEntry[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > CARD_QUEUE.entries) return null;
  const list = value.map(deckEntryOf);
  return list.every((item): item is PlanEntry => item !== null) ? list : null;
}

export function planEntryOf(body: unknown): PlanEntryBlob | null {
  const entry = deckEntryOf(body);
  const sealed = isObject(body) && typeof body.sealed === "string" ? fromBase64url(body.sealed) : null;
  return entry && sealed && sealed.length <= MAX_SEALED_CHANGE_BYTES ? { ...entry, sealed } : null;
}

export function sentDeckOf(body: unknown): SentDeckBlob | null {
  const entry = deckEntryOf(body);
  const sealed = isObject(body) && typeof body.sealed === "string" ? fromBase64url(body.sealed) : null;
  return entry && sealed && sealed.length <= MAX_SEALED_DECK_BYTES ? { ...entry, sealed } : null;
}

export function pairingCodeOf(body: unknown): PairingCode | null {
  if (
    !isObject(body) ||
    typeof body.code !== "string" ||
    !/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{2}$/.test(body.code) ||
    !isTime(body.code_expires_at)
  )
    return null;
  return { code: body.code, expiresAt: body.code_expires_at };
}

export function linkCreatedOf(body: unknown): LinkCreated | null {
  const code = pairingCodeOf(body);
  if (
    !code ||
    !isObject(body) ||
    !isText(body.link_id, 64) ||
    !isText(body.connector_url) ||
    !/^https?:\/\/[^\s]+\/mcp$/.test(body.connector_url)
  )
    return null;
  const maxConnections = maxConnectionsOf(body.max_connections);
  return maxConnections === null
    ? null
    : { ...code, linkId: body.link_id, connectorUrl: body.connector_url, maxConnections };
}

export function linkStateOf(body: unknown): LinkState | null {
  if (!isObject(body) || !isTime(body.created) || !isTime(body.deleted_after)) return null;
  const connections = connectionsOf(body.connections);
  const maxConnections = maxConnectionsOf(body.max_connections);
  const decks = decksOf(body.decks);
  const plan = planEntriesOf(body.plan);
  if (!connections || maxConnections === null || !decks || !plan) return null;
  const optional = (value: unknown) => (isTime(value) ? value : null);
  return {
    created: body.created,
    uploaded: optional(body.uploaded),
    checked: optional(body.checked),
    deletedAfter: body.deleted_after,
    connections,
    maxConnections,
    decks,
    plan,
  };
}

/** An upload's or heartbeat's answer: the connections, which carry what is new, their places, the deck and the plan changes waiting. */
export function contactOf(
  body: unknown,
): { at: number; connections: Connection[]; maxConnections: number; decks: SentDeckEntry[]; plan: PlanEntry[] } | null {
  if (!isObject(body)) return null;
  const at = isTime(body.uploaded) ? body.uploaded : body.checked;
  const connections = connectionsOf(body.connections);
  const maxConnections = maxConnectionsOf(body.max_connections);
  const decks = decksOf(body.decks);
  const plan = planEntriesOf(body.plan);
  return isTime(at) && connections && maxConnections !== null && decks && plan
    ? { at, connections, maxConnections, decks, plan }
    : null;
}

/** A link's challenge; `terms`: what the answer says besides it, for the proof (an `open` challenge's `work`). */
export function challengeOf(
  body: unknown,
): { challenge: string; expiresAt: number; terms: Record<string, unknown> } | null {
  if (!isObject(body) || !isText(body.challenge, 128) || !isTime(body.expires_at)) return null;
  const terms = Object.fromEntries(
    Object.entries(body).filter(([name]) => name !== "challenge" && name !== "expires_at"),
  );
  return { challenge: body.challenge, expiresAt: body.expires_at, terms };
}
