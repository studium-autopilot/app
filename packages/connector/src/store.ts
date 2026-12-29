/**
 * What the connector keeps, and the interface to the store that keeps it (the Worker implements it on D1, `apps/connector`).
 * Nothing here is readable alone: the snapshot is sealed with the link's key K, K is stored only wrapped under live secrets,
 * and every secret is stored as a hash (docs/connector.md). The store is plain rows; the rules live in the callers.
 */

import type { FileKind, FileStore } from "./file/fileStore";
import type { InboxStore, PackStore, PlanInboxStore, TextStore } from "./storeContent";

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
   * The app announced that it uploads its cards and that new decks and card changes may be among the changes it applies
   * (`CARDS_HEADER`), once its student saw the consent that says so. Never without `deletes`; it follows the app's last call.
   */
  cards?: boolean;
  /**
   * The app announced that its snapshot carries the student's own pages and that it takes changes of them (`PAGES_HEADER`). Never
   * without `cards`; it follows the app's last call.
   */
  pages?: boolean;
  /**
   * The text pack (docs/connector.md): when the last one was taken, null while none is stored; its bytes; and the
   * uploads on `textDay` (Berlin), for the limits. Absent: none (a store without text).
   */
  textAt?: number | null;
  textBytes?: number | null;
  textDay?: string | null;
  textsToday?: number;
  /** The card pack, likewise. */
  cardsAt?: number | null;
  cardsBytes?: number | null;
  cardsDay?: string | null;
  cardsToday?: number;
  /**
   * The link's own cap of grants, set only by hand for the maintainer's own links (docs/connector.md); absent or null:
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

/** A cap every link shares: at most `max` on UTC day `day` (days since 1970). */
export interface SharedDay {
  day: number;
  max: number;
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
  put(
    lookup: string,
    record: ApprovalAnswer,
    now: number,
    limits: Pick<WriteLimits, "day" | "perDay">,
  ): Promise<"stored" | "answered" | "limited" | "gone">;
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
  /** Links kept this run although they ran out: their text or card pack couldn't be deleted (they go with the next run). */
  keep?: readonly string[];
  /**
   * Links whose packs this run deleted: a link seen again since, which the sweep keeps, names no pack any more unless it
   * uploaded one after `now`.
   */
  packsRemoved?: readonly string[];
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
  /** Packs deleted because no link has their id any more, null when R2 failed; absent in a store without packs. */
  strayPacks?: number | null;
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
    link: {
      id: string;
      credentialHash: string;
      now: number;
      decks: boolean;
      plan?: boolean;
      deletes?: boolean;
      cards?: boolean;
      pages?: boolean;
      challengeUntil?: number;
    },
    caps: { max: number; day: number; perDay: number; openPerDay?: number },
  ): Promise<"created" | "full" | "today" | "open_today" | "used">;
  link(id: string): Promise<LinkRecord | null>;
  /** False when the link is gone or `limits` refuse the upload, checked and written in one step. */
  saveSnapshot(linkId: string, sealed: Uint8Array, now: number, limits: WriteLimits): Promise<boolean>;
  /** The heartbeat, written only when the last was `every` ms ago or more (checked as it writes). */
  checked(linkId: string, now: number, every: number): Promise<void>;
  /** Sets the link's `decks` to `on`; writes only where it differs (checked as it writes). */
  announceDecks(linkId: string, on: boolean): Promise<void>;
  /**
   * Sets the link's `plan`, `deletes` (only with `plan`) and `cards` (only with both), likewise; absent in a store without the plan
   * inbox.
   */
  announcePlan?(linkId: string, on: boolean, deletes: boolean, cards: boolean, pages: boolean): Promise<void>;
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
  updateTokens(
    grant: GrantRecord,
    tokens: GrantTokens,
    refreshExpiresAt: number,
    now: number,
    day: string,
  ): Promise<boolean>;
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
  registerClient(
    client: RegisteredClient,
    limit: { day: number; perDay: number; max: number },
  ): Promise<"registered" | "today" | "full">;
  registeredClient(id: string): Promise<RegisteredClient | null>;

  /** Everything but the decks and plan changes, which `inbox.deleteExpired` and `plans.deleteExpired` sweep. */
  sweep(cutoffs: SweepCutoffs): Promise<Omit<SweepCounts, "decks" | "planChanges" | "strayPacks">>;
  /** Deletes pairing and authorization codes that ran out before `now`, and registered clients without a grant made before `unusedClientsSince`. */
  deleteExpired(cutoffs: Pick<SweepCutoffs, "now" | "unusedClientsSince">): Promise<HourlyCounts>;

  /** The decks AI clients sent, one per link (`apps/connector/src/d1Inbox.ts`). */
  inbox: InboxStore;
  /**
   * The links with a text or card pack the daily sweep with `cutoffs` will delete: those not seen since, and those without a grant that
   * outlives the sweep whose last code is older. Their packs go first (`app/janitor.ts`). Absent in a store without text.
   */
  staleLinks?(cutoffs: SweepCutoffs): Promise<string[]>;
  /**
   * Deletes the packs in R2 whose link is gone: how many, null when R2 failed. A link's packs go before its row, but a Worker rolled
   * back to before a kind of pack doesn't know to delete it. Absent in a store without text.
   */
  removeStrayPacks?(): Promise<number | null>;
  /**
   * The text packs (docs/connector.md). A store without it (no R2 binding) keeps no text: `PUT /v1/text` answers
   * 503 `text_off` and no link is offered the text tools.
   */
  text?: TextStore;
  /** The card packs, on the same bucket; a store without it answers `PUT /v1/cards` with 503 `cards_off`. */
  cards?: PackStore;

  /**
   * The changes AI clients sent, within the link's `QueueCaps`. A store without it (the Worker's before its migration) has no plan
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
export * from "./storeContent";
