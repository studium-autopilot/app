/**
 * What the connector keeps, and the interface to the store that keeps it (the Worker implements it on D1, `apps/connector`).
 * Nothing here is readable alone: the snapshot is sealed with the link's key K, K is stored only wrapped under live secrets,
 * and every secret is stored as a hash (docs/connector.md › Crypto). The store is plain rows; the rules live in the callers.
 */
import type { AgentSnapshot } from "@studium-autopilot/core";
import type { FileAccess } from "./file/fileAccess";
import type { FileKind, FileStore } from "./file/fileStore";
import type { DeckPayload } from "./inbox/deckPayload";
import type { PlanChange } from "./plan/planChange";
import type { OpenTextPack, StoredText } from "./text/readTextPack";

/** A student's device link: who may upload (the hash of its credential), the sealed snapshot and its times (ms). */
export interface LinkRecord {
  id: string;
  credentialHash: string;
  createdAt: number;
  /** The last pairing code made; a link without a grant a day after it is deleted. */
  pairedAt: number;
  /** Pairing codes made on `codeDay` (Berlin), for the code limits; `codeDay` is null before the first. */
  codeDay: string | null;
  codesToday: number;
  /** The last upload or heartbeat; a link not seen for 30 days is deleted. */
  seenAt: number;
  /** `sealSnapshot`'s blob as the device made it, or null before the first upload. */
  snapshot: Uint8Array | null;
  uploadedAt: number | null;
  checkedAt: number | null;
  /** Uploads on `uploadDay` (Berlin), and the last one, for the upload limits. */
  uploadDay: string | null;
  uploadsToday: number;
  lastUploadAt: number | null;
  /**
   * The app announced that it shows decks an assistant sends, once its student saw the consent that says so (`DECKS_HEADER`): only
   * then does `/mcp` list `send_flashcards`. It follows the app's last call: a build without decks installed over one with them
   * (TestFlight's newest build, 24.11.2026) turns it off again.
   */
  decks: boolean;
  /**
   * The app announced that it applies Lernplan changes an assistant sends (`PLAN_HEADER`), once its student saw the consent that
   * says so: only then does `/mcp` list `update_study_plan`. It follows the app's last call, as `decks`. Absent: false (a store
   * without the plan inbox).
   */
  plan?: boolean;
  /**
   * The app announced that the Lernplan changes it applies may also delete decks (`DECK_DELETES_HEADER`), once its student saw the
   * consent that says so: only then does `/mcp` list `delete_flashcards`. Never without `plan`; it follows the app's last call.
   */
  deletes?: boolean;
  /**
   * The text pack (docs/connector.md › Document text): when the last one was taken, null while none is stored; its bytes; and the
   * uploads on `textDay` (Berlin), for the limits. Absent: none (a store without text).
   */
  textAt?: number | null;
  textBytes?: number | null;
  textDay?: string | null;
  textsToday?: number;
  /**
   * The link's own cap of grants, set only by hand for the maintainer's own links (docs/connector.md › Pairing); absent or null:
   * `MAX_GRANTS`.
   */
  maxGrants?: number | null;
  /**
   * The link's app answers file requests (docs/connector.md › Files): how it is woken; its push address sealed under K
   * (`file/pushTarget.ts`), null until it has one; when the registration last changed; the requests on `fileDay` (Berlin).
   * Absent or a null kind: none (a store without files, or an app that doesn't answer them).
   */
  fileKind?: FileKind | null;
  filePush?: Uint8Array | null;
  fileAt?: number | null;
  fileDay?: string | null;
  filesToday?: number;
}

/**
 * Who asked: a known client on the web, a known client's program on the student's computer (both named by their metadata URL's
 * host), or a program that registered here, which nobody vouches for.
 */
export type ClientKind = "web" | "local" | "registered";

export interface ClientInfo {
  id: string;
  kind: ClientKind;
  /** The host the consent page and the app name: the metadata URL's for known clients, the redirect's for registered ones. */
  host: string;
}

/** A secret the grant handed out: its hash, until when it counts, and K wrapped under it. */
export interface TokenSlot {
  hash: string;
  expiresAt: number;
  key: string;
}

export interface GrantTokens {
  /** Live access tokens, newest last: the newest and up to two the client may still use while it switches. */
  access: TokenSlot[];
  /** Refresh tokens that may be redeemed: normally one, up to three after replays of the last redeemed one. */
  refresh: TokenSlot[];
  /** The refresh token redeemed last: if the client lost the answer, it may ask again with it (`replays` times). */
  redeemed: (TokenSlot & { replays: number }) | null;
  /** Hashes of the last refresh tokens issued: one of these used again means a stolen token, and the grant ends. */
  issued: string[];
}

/** One AI client's connection to a link. */
export interface GrantRecord {
  id: string;
  linkId: string;
  client: ClientInfo;
  /** The MCP URL the tokens are for (RFC 8707 audience). */
  resource: string;
  scope: string;
  createdAt: number;
  /** When the last refresh token runs out (30 days idle): the grant ends then, and only then. */
  refreshExpiresAt: number;
  refreshedAt: number;
  /** When the app confirmed it showed the student this grant ("Neue Verbindung … warst du das?"), null until then. */
  acknowledgedAt: number | null;
  /**
   * When it ended before the app acknowledged it (revoked by its client, a reused refresh token, run out): the row stays as its
   * tombstone, with no tokens, until the app acknowledges it. Null while it lives.
   */
  endedAt: number | null;
  /** Bumped on every token change, so two refreshes at once can't both write. */
  version: number;
  /** Refreshes on `refreshDay` (Berlin), for the refresh limit. */
  refreshDay: string | null;
  refreshesToday: number;
  tokens: GrantTokens;
}

/** When a link may write another pairing code or upload: `every` ms after the last one, and at most `perDay` on `day` (Berlin). */
export interface WriteLimits {
  day: string;
  every: number;
  perDay: number;
}

/** A pairing code waiting to be typed: K wrapped under the pepper and the code. */
export interface PairingRecord {
  linkId: string;
  key: string;
  expiresAt: number;
}

/**
 * The app's answer to a sign-in it was asked to approve, under HMAC(pepper, request id): `yes` with K wrapped under the pepper and
 * the id until the browser that holds the sign-in takes it, then `used`; `no` without K. It stays until the request runs out, so
 * a request is answered once.
 */
export interface ApprovalRecord {
  linkId: string;
  answer: "yes" | "no" | "used";
  /** K wrapped (`approvalSecret`), for a `yes` not yet taken; else null. */
  key: string | null;
  expiresAt: number;
}

/** An answer as the app gives it, with a random `nonce` that marks the row this answer writes (a repeat brings another). */
export interface ApprovalAnswer extends ApprovalRecord {
  answer: "yes" | "no";
  nonce: string;
}

export interface ApprovalStore {
  /** The answer to request `lookup`, or null when there is none that runs out after `now`. */
  get(lookup: string, now: number): Promise<ApprovalRecord | null>;
  /**
   * Writes the link's answer in place of an earlier one of the same link, and counts it as one of the link's pairing codes of
   * `limits.day` (`limits.perDay`), all checked by the statement that writes and done only for the row `record.nonce` marks:
   * `answered` when the request has an answer already (a repeat writes nothing), `limited` when the day's codes are spent, `gone`
   * when the link is.
   */
  put(lookup: string, record: ApprovalAnswer, now: number, limits: Pick<WriteLimits, "day" | "perDay">): Promise<"stored" | "answered" | "limited" | "gone">;
  /** Marks the `yes` whose wrapped K is `key` used; of two callers at once only one gets true. */
  take(lookup: string, key: string, now: number): Promise<boolean>;
}

/** An authorization code: what it was issued for, and K wrapped under it. */
export interface AuthorizationCodeRecord {
  client: ClientInfo;
  redirectUri: string;
  challenge: string;
  resource: string;
  scope: string;
  linkId: string;
  key: string;
  expiresAt: number;
}

/** A client that registered with `/register` (RFC 7591). */
export interface RegisteredClient {
  id: string;
  redirectUris: string[];
  createdAt: number;
}

/** What the janitor deletes: rows that ran out before `now`, and links and clients idle since the cutoffs. */
export interface SweepCutoffs {
  now: number;
  /** Links not seen since. */
  unseenSince: number;
  /** Links without a grant whose last pairing code is older. */
  unpairedSince: number;
  /** Registered clients without a grant, registered before. */
  unusedClientsSince: number;
  /** Links kept this run although they ran out: their text pack couldn't be deleted (they go with the next run). */
  keep?: readonly string[];
  /**
   * Links whose text pack this run deleted: a link seen again since, which the sweep keeps, names no pack any more unless it
   * uploaded one after `now`.
   */
  textsRemoved?: readonly string[];
}

export interface SweepCounts {
  pending: number;
  grants: number;
  links: number;
  clients: number;
  /** Decks that waited 14 days untaken. */
  decks: number;
  /** Lernplan changes that waited 7 days unapplied. */
  planChanges: number;
}

/**
 * What the hourly janitor deletes: codes that ran out, registered clients without a grant, and on a store with files the requests
 * that ran out (null when R2 failed and they stay).
 */
export type HourlyCounts = Pick<SweepCounts, "pending" | "clients"> & { files?: number | null };

/** What the store holds in all, for the caps on new links. */
export interface StoreUsage {
  links: number;
  /** The database's size as the platform reports it, indexes and free pages included; null when it doesn't say. */
  bytes: number | null;
}

export interface ConnectorStore {
  usage(): Promise<StoreUsage>;
  /**
   * Refused (`full`) when `max` links exist, or (`today`) when `perDay` were made on `day` (UTC, days since 1970) or a later day;
   * checked and counted with the insert in one transaction.
   */
  /**
   * `openPerDay`: the link came through `open`, which has its own cap of the UTC day besides `perDay`, counted on the same row
   * (`open_today` when it is used up). `challengeUntil`: an attestation made it, with the challenge whose id is the link's; that
   * id stays taken until then, also after the link is deleted (`used` when it was taken).
   */
  createLink(
    link: { id: string; credentialHash: string; now: number; decks: boolean; plan?: boolean; deletes?: boolean; challengeUntil?: number },
    caps: { max: number; day: number; perDay: number; openPerDay?: number },
  ): Promise<"created" | "full" | "today" | "open_today" | "used">;
  link(id: string): Promise<LinkRecord | null>;
  /** False when the link is gone or `limits` refuse the upload, checked and written in one step. */
  saveSnapshot(linkId: string, sealed: Uint8Array, now: number, limits: WriteLimits): Promise<boolean>;
  /** The heartbeat, written only when the last was `every` ms ago or more (checked as it writes). */
  checked(linkId: string, now: number, every: number): Promise<void>;
  /** Sets the link's `decks` to `on`; writes only where it differs (checked as it writes). */
  announceDecks(linkId: string, on: boolean): Promise<void>;
  /** Sets the link's `plan` and `deletes` (only with `plan`), likewise; absent in a store without the plan inbox. */
  announcePlan?(linkId: string, on: boolean, deletes: boolean): Promise<void>;
  /** The link, its grants and its pending codes. */
  deleteLink(linkId: string): Promise<void>;

  /**
   * Replaces the link's open pairing code, if any, deletes its authorization codes that ran out, and counts the code; false when
   * the link is gone or `limits` refuse it, checked and written in one step.
   */
  putPairing(lookup: string, pairing: PairingRecord, now: number, limits: WriteLimits): Promise<boolean>;
  pairing(lookup: string, now: number): Promise<PairingRecord | null>;
  /** Removes and returns a live code; of two callers at once only one gets it. */
  takePairing(lookup: string, now: number): Promise<PairingRecord | null>;

  /** The app's answers to sign-ins it was asked to approve (`oauth/approval.ts`), at most one per link. */
  approvals: ApprovalStore;

  /** False when the link is gone. */
  putAuthorizationCode(key: string, code: AuthorizationCodeRecord): Promise<boolean>;
  /** Removes and returns the code, expired or not: a code is spent by its first use, whatever happens next. */
  takeAuthorizationCode(key: string): Promise<AuthorizationCodeRecord | null>;

  /** The link's grants, tombstones included, and its places: its own `maxGrants`, else `max`. */
  grantPlaces(linkId: string, max: number): Promise<{ taken: number; places: number }>;
  /** False when the link is gone or has its places taken (its own `maxGrants`, else `max`); checked and written in one step. */
  createGrant(grant: GrantRecord, max: number): Promise<boolean>;
  grant(id: string): Promise<GrantRecord | null>;
  /** The grant and its link in one read: what every MCP request needs. */
  grantWithLink(id: string): Promise<{ grant: GrantRecord; link: LinkRecord } | null>;
  /** Writes new tokens and counts the refresh on `day` only if the grant still has `version`; false when another request changed it first. */
  updateTokens(grant: GrantRecord, tokens: GrantTokens, refreshExpiresAt: number, now: number, day: string): Promise<boolean>;
  /** The app's "Trennen": a grant of that link, live or a tombstone, is deleted. */
  deleteGrant(id: string, linkId: string): Promise<boolean>;
  /**
   * The grant ends without the app: deleted if the app acknowledged it, else its tokens and K go and the row stays as its
   * tombstone, so the app still shows the student this connection.
   */
  endGrant(id: string, now: number): Promise<void>;
  grantsOf(linkId: string): Promise<GrantRecord[]>;
  /** False when the link has no such grant. A live grant is marked seen (only the first time writes), a tombstone deleted. */
  acknowledge(grantId: string, linkId: string, now: number): Promise<boolean>;

  /**
   * Refused (`today`) when `perDay` clients registered on `day` (UTC, days since 1970) or a later day already, or (`full`) when
   * `max` registered clients exist; checked and counted with the insert in one transaction.
   */
  registerClient(client: RegisteredClient, limit: { day: number; perDay: number; max: number }): Promise<"registered" | "today" | "full">;
  registeredClient(id: string): Promise<RegisteredClient | null>;

  /** Everything but the decks and plan changes, which `inbox.deleteExpired` and `plans.deleteExpired` sweep. */
  sweep(cutoffs: SweepCutoffs): Promise<Omit<SweepCounts, "decks" | "planChanges">>;
  /** Deletes pairing and authorization codes that ran out before `now`, and registered clients without a grant made before `unusedClientsSince`. */
  deleteExpired(cutoffs: Pick<SweepCutoffs, "now" | "unusedClientsSince">): Promise<HourlyCounts>;

  /** The decks AI clients sent, one per link (`apps/connector/src/d1Inbox.ts`). */
  inbox: InboxStore;
  /**
   * The links with a text pack the daily sweep with `cutoffs` will delete: those not seen since, and those without a grant that
   * outlives the sweep whose last code is older. Their text packs go first (`app/janitor.ts`). Absent in a store without text.
   */
  staleLinks?(cutoffs: SweepCutoffs): Promise<string[]>;
  /**
   * The text packs (docs/connector.md › Document text). A store without it (no R2 binding) keeps no text: `PUT /v1/text` answers
   * 503 `text_off` and no link is offered the text tools.
   */
  text?: TextStore;

  /**
   * The Lernplan changes AI clients sent, up to five per link. A store without it (the Worker's before its migration) has no plan
   * inbox: no link is offered `update_study_plan`, and the app's listings name no changes.
   */
  plans?: PlanInboxStore;

  /**
   * The requests for files and the copies the devices sent (docs/connector.md › Files). A store without it (no R2 binding) keeps
   * none: the file routes answer 503 `files_off` and no link is offered `get_document`.
   */
  files?: FileStore;
}

/**
 * A deck an AI client sent (`send_flashcards`), waiting for the app: sealed under K (`inbox/deckBlob.ts`), so the store holds no
 * card text. One per link; it goes with its grant (Trennen), its link, when the app takes or discards it, or after 14 days.
 */
export interface DeckRecord {
  id: string;
  linkId: string;
  /** The grant that sent it: only it may replace it, and the app is shown it only once the student acknowledged that grant. */
  grantId: string;
  sentAt: number;
  expiresAt: number;
  /** `sealDeck`'s blob. */
  sealed: Uint8Array;
}

/** A deck as the app's listings name it: no blob. */
export type DeckEntry = Omit<DeckRecord, "sealed" | "linkId">;

/**
 * What the server keeps beside a deck so a send decides without opening it (`inbox/deckCheck.ts`): the HMAC of its payload's JSON
 * under K, which tells a resend of the same notes, and its title sealed under K, which `deck_waiting` names to the grant that sent it.
 */
export interface DeckCheck {
  digest: Uint8Array;
  title: Uint8Array;
}

/** A waiting deck as a send compares it: its entry and check, never its blob. */
export type WaitingDeck = DeckEntry & DeckCheck;

/** What a send needs to decide: the link's deck (whoever sent it, run out or not) and its sends on `day`; null when the link is gone. */
export interface InboxState {
  waiting: WaitingDeck | null;
  sentToday: number;
  /** The sending grant still exists and hasn't ended. */
  grantLive: boolean;
}

export interface InboxStore {
  state(linkId: string, grantId: string, day: string): Promise<InboxState | null>;
  /**
   * Writes the deck and counts the send on `day`, all checked by the statement that writes: the grant is live and of the link, the
   * link has sent fewer than `perDay` on `day`, and the link has no deck, or one that ran out by `now`, or `replaces` names the
   * deck that waits and it is this grant's. False when any of that fails; then nothing is written.
   */
  put(deck: DeckRecord & DeckCheck, rules: { replaces: string | null; now: number; day: string; perDay: number }): Promise<boolean>;
  /** The link's deck the app may see: from a grant the student acknowledged, not run out. At most one. */
  listed(linkId: string, now: number): Promise<DeckEntry[]>;
  /** That deck, if `listed` would name it. */
  served(id: string, linkId: string, now: number): Promise<DeckRecord | null>;
  /** The app took or discarded it; false when the link has no such deck. */
  remove(id: string, linkId: string): Promise<boolean>;
  /** Decks that ran out by `now`; how many. */
  deleteExpired(now: number): Promise<number>;
}

/**
 * A Lernplan change an AI client sent (`update_study_plan`), waiting for the app: sealed under K (`plan/changeBlob.ts`), so the
 * store holds no chapter id, module or share. Immutable: the app applies each once and deletes it. It goes with its grant
 * (Trennen), its link, when the app applied it, or after 7 days.
 */
export interface PlanRecord {
  id: string;
  linkId: string;
  /** The grant that sent it: the app is shown it only once the student acknowledged that grant. */
  grantId: string;
  sentAt: number;
  expiresAt: number;
  /** `sealPlanChange`'s blob. */
  sealed: Uint8Array;
}

/** A change as the app's listings name it: no blob. */
export type PlanStoreEntry = Omit<PlanRecord, "sealed" | "linkId">;

/** What a write needs to decide; null when the link is gone. Changes that ran out by `now` count nowhere. */
export interface PlanInboxState {
  /** This grant's newest waiting change, with its blob: a resend of the same change writes nothing. */
  own: (PlanStoreEntry & { sealed: Uint8Array }) | null;
  /** The link's waiting changes, whoever sent them. */
  waiting: number;
  /**
   * Their sealed bytes: the sum of `PlanRecord.sealed.length`, the same measure `put` checks `maxBytes` in and the writer adds a
   * new change's in. A store that keeps the blob encoded keeps that length beside it (D1: a `sealed_bytes` column written from
   * `sealed.length`) and sums it, never the encoded text's `LENGTH`: with another measure a write near the cap passes the
   * writer's check, is refused by `put` and answers `busy` instead of `changes_waiting`.
   */
  bytes: number;
  /** Writes on `day`. */
  sentToday: number;
  grantLive: boolean;
}

export interface PlanInboxStore {
  state(linkId: string, grantId: string, day: string, now: number): Promise<PlanInboxState | null>;
  /**
   * Writes the change and counts it on `day`, all checked by the statement that writes: the grant is live and of the link, the
   * link wrote fewer than `perDay` on `day`, and with it the link's changes not run out by `now` stay within `maxEntries` and
   * `maxBytes` sealed bytes (the sum of `sealed.length`, as `PlanInboxState.bytes`). False when any of that fails; then nothing
   * is written.
   */
  put(change: PlanRecord, rules: { now: number; day: string; perDay: number; maxEntries: number; maxBytes: number }): Promise<boolean>;
  /** The link's changes the app may see, oldest first: from grants the student acknowledged and that haven't ended, not run out. */
  listed(linkId: string, now: number): Promise<PlanStoreEntry[]>;
  /** That change, if `listed` would name it. */
  served(id: string, linkId: string, now: number): Promise<PlanRecord | null>;
  /** The app applied it; false when the link has no such change. */
  remove(id: string, linkId: string): Promise<boolean>;
  /** Changes that ran out by `now`; how many. */
  deleteExpired(now: number): Promise<number>;
}

/** A request body the Worker hands on without reading it (the text pack): its declared length and the platform's stream. */
export interface PassedBody {
  length: number;
  /** The platform's body stream (a Worker's `ReadableStream`), or bytes in tests; only the text store touches it. */
  stream: unknown;
}

/**
 * The text packs: the link row's columns (D1) and the objects (R2), one per link under its id. The rows decide; the objects
 * hold what the app sealed, which the server can't read without K.
 */
export interface TextStore {
  /**
   * Counts an upload of `bytes` for the link and marks it stored at `now`, checked by the statement that writes: the last
   * `limits.every` ms ago or more and fewer than `limits.perDay` on `limits.day`. False when the link is gone or a limit refuses.
   */
  claim(linkId: string, bytes: number, now: number, limits: WriteLimits): Promise<boolean>;
  /** Writes the object; false when the platform refused it (a body shorter or longer than its length, a storage failure). */
  put(linkId: string, body: PassedBody): Promise<boolean>;
  /** The link's object, of the size the row names; null when there is none. */
  get(linkId: string, bytes: number): Promise<StoredText | null>;
  /** Marks the link as holding no pack (the row's columns; the day's count stays). */
  clear(linkId: string): Promise<void>;
  /** Deletes the objects of these links (none there is fine); false when the platform failed, then any of them may remain. */
  remove(linkIds: readonly string[]): Promise<boolean>;
  /**
   * Counts `reads` of R2's reads on UTC day `day` (days since 1970), for every link together, checked by the statement that writes:
   * false when they would pass `max` (`text/readBudget.ts`).
   */
  reserveReads(day: number, reads: number, max: number): Promise<boolean>;
}

/** What a text tool gets: the link's pack opened, none stored, one this server can't open, or the link's day of calls spent. */
export type TextLoad =
  | { kind: "ok"; pack: OpenTextPack }
  | { kind: "none" }
  | { kind: "unreadable" }
  | { kind: "limited"; retryAfter: number }
  /** R2's reads of the day are spent, everyone's together (`text/readBudget.ts`). */
  | { kind: "spent"; retryAfter: number };

/** What a snapshot load gives the tools: the snapshot and when it arrived and was last confirmed (ms). */
export interface SnapshotRecord {
  snapshot: AgentSnapshot;
  /** When the server received this snapshot (ms). */
  uploadedAt: number;
  /** The app's last upload or "nothing changed" heartbeat (ms). */
  checkedAt: number;
}

export type SnapshotLoad =
  | { kind: "ok"; record: SnapshotRecord }
  /** Connected, nothing uploaded yet. */
  | { kind: "none" }
  /** Uploaded by an app whose contract this server can't read, or sealed with another key. */
  | { kind: "unreadable" };

/**
 * What a live access token opens: its grant and, when a tool needs it, the student's snapshot; with a real grant also the inbox,
 * where `send_flashcards` queues a deck under K without opening the snapshot, and on a link whose app applies Lernplan changes the
 * plan inbox, where `update_study_plan` queues one. The dev token has neither.
 */
export interface Access {
  grantId: string;
  snapshot(): Promise<SnapshotLoad>;
  deck?: DeckSender;
  plan?: PlanWriter;
  /** With `plan`: its app deletes the decks a change names (`LinkRecord.deletes`), so `delete_flashcards` is offered. */
  deletes?: true;
  /** The link's text pack, for a link that stored one on a store that keeps text; each call counts towards the link's day. */
  text?: () => Promise<TextLoad>;
  /** A file from the link's device, for a link whose app answers file requests and that has a text pack (`file/fileAccess.ts`). */
  file?: FileAccess;
}

/** What `send_flashcards` asks the inbox to do, and what came of it (`inbox/deckStore.ts`). */
export type DeckSend =
  /** Written. `replaced`: this grant's earlier deck, still waiting, is gone. */
  | { kind: "queued" | "replaced"; id: string; expiresAt: number }
  /** This grant's deck with the same notes waits already: nothing written (an agent's retry). */
  | { kind: "unchanged"; id: string; expiresAt: number }
  /** A deck waits: this grant's (its title and time; `replace` would take its place) or another's (nothing about it). */
  | { kind: "waiting"; own: { title: string; sentAt: number } | null }
  /** The day's sends are spent: until Berlin midnight. */
  | { kind: "limited"; retryAfter: number }
  /** Other sends or the app changed the link's deck as this one wrote, twice: nothing written, a moment later it may go in. */
  | { kind: "busy" }
  /** Sealed, it would pass the store's cap. */
  | { kind: "tooLarge"; bytes: number }
  /** The grant or the link ended while the request ran. */
  | { kind: "ended" };

export interface DeckSender {
  send(payload: DeckPayload, replace: boolean): Promise<DeckSend>;
}

/** What `update_study_plan` asks the plan inbox to do, and what came of it (`plan/planStore.ts`). `waiting`: with this one. */
export type PlanWrite =
  | { kind: "queued"; id: string; expiresAt: number; waiting: number }
  /** This grant's newest waiting change is the same: nothing written (an agent's retry). */
  | { kind: "unchanged"; id: string; expiresAt: number; waiting: number }
  /** The link's waiting changes are at their caps: the app hasn't picked up earlier ones. */
  | { kind: "full"; waiting: number }
  /** The day's writes are spent: until Berlin midnight. */
  | { kind: "limited"; retryAfter: number }
  /** Other writes or the app changed the link's changes as this one wrote, twice. */
  | { kind: "busy" }
  /** Sealed, it would pass the cap of one change. */
  | { kind: "tooLarge"; bytes: number }
  /** The grant or the link ended while the request ran. */
  | { kind: "ended" };

export interface PlanWriter {
  write(change: PlanChange): Promise<PlanWrite>;
  /** How many changes wait for the app, whoever sent them (`study_plan`'s `changes_waiting`). */
  waiting(): Promise<number>;
}

export interface Authenticator {
  /** The access of a live token for `resource` (the MCP URL it was issued for), else null: unknown, expired, revoked. */
  authenticate(token: string, resource: string): Promise<Access | null>;
}
