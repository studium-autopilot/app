/** Deck inbox, study-plan inbox, document text, snapshot, and access contracts for the connector store. */
/**
 * What the connector keeps, and the interface to the store that keeps it (the Worker implements it on D1, `apps/connector`).
 * Nothing here is readable alone: the snapshot is sealed with the link's key K, K is stored only wrapped under live secrets,
 * and every secret is stored as a hash (docs/connector.md). The store is plain rows; the rules live in the callers.
 */
import type { AgentSnapshot } from "@studium-autopilot/core";
import type { OpenCardPack } from "./cards/readCardPack";
import type { QueueCaps } from "./client/contract";
import type { FileAccess } from "./file/fileAccess";

import type { DeckPayload } from "./inbox/deckPayload";
import type { PlanChange } from "./plan/planChange";
import type { OpenTextPack, StoredText } from "./text/readTextPack";
import type { SharedDay, WriteLimits } from "./store";

/** A student's device link: who may upload (the hash of its credential), the sealed snapshot and its times (ms). */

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
  put(
    deck: DeckRecord & DeckCheck,
    rules: { replaces: string | null; now: number; day: string; perDay: number },
  ): Promise<boolean>;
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
  /** It carries cards or a new deck, so only an app that takes them is shown it (`QueueCaps.cards`). */
  cards?: boolean;
  /** It is about a page of the student's own, so only an app that takes them is shown it (`QueueCaps.pages`). */
  pages?: boolean;
}

/** A change as the app's listings name it: no blob. */
export type PlanStoreEntry = Omit<PlanRecord, "sealed" | "linkId" | "cards" | "pages">;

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
  put(
    change: PlanRecord,
    rules: { now: number; day: string; perDay: number; maxEntries: number; maxBytes: number },
  ): Promise<boolean>;
  /**
   * The link's changes the app may see, oldest first: from grants the student acknowledged and that haven't ended, not run out, and
   * within what its app reads (`caps`: that many, none larger, none with cards or pages unless it takes them). One past them stays, unlisted,
   * for an app that takes it or until it runs out: an app installed over a newer one would read it as broken and delete it.
   */
  listed(linkId: string, now: number, caps: Omit<QueueCaps, "bytes">): Promise<PlanStoreEntry[]>;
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

/** A pack's object as the tools read it. */
export interface PackObjects {
  /** The link's object, of the size the row names; null when there is none. */
  get(linkId: string, bytes: number): Promise<StoredText | null>;
}

/**
 * The text packs, or the card packs: the link row's columns (D1) and the objects (R2), one per link under its id. The rows decide;
 * the objects hold what the app sealed, which the server can't read without K.
 */
export interface PackStore extends PackObjects {
  /**
   * Counts an upload of `bytes` for the link and marks it stored at `now`, checked by the statement that writes: the last
   * `limits.every` ms ago or more, fewer than `limits.perDay` on `limits.day`, and fewer than `all.max` packs of every link and
   * kind on `all.day`. False when the link is gone or a limit refuses; then it counts nowhere, so a link that asks over and over
   * takes nothing from the others.
   */
  claim(linkId: string, bytes: number, now: number, limits: WriteLimits, all: SharedDay): Promise<boolean>;
  /** Writes the object; false when the platform refused it (a body shorter or longer than its length, a storage failure). */
  put(linkId: string, body: PassedBody): Promise<boolean>;
  /** Marks the link as holding no pack (the row's columns; the day's count stays). */
  clear(linkId: string): Promise<void>;
  /** Deletes the objects of these links (none there is fine); false when the platform failed, then any of them may remain. */
  remove(linkIds: readonly string[]): Promise<boolean>;
}

/** The text packs' store, which also counts what everyone's reads of packs together ask of R2. */
export interface TextStore extends PackStore {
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

/** What a card tool gets: as `TextLoad`, for the card pack. */
export type CardsLoad = { kind: "ok"; pack: OpenCardPack } | Exclude<TextLoad, { kind: "ok" }>;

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
  /**
   * The link's card pack, for a link whose app uploads its cards and applies card changes: so `flashcards` and `update_flashcards`
   * are offered, and `deck` queues new decks as plan changes (`inbox/queuedDecks.ts`). It is `none` until the first upload.
   */
  cards?: () => Promise<CardsLoad>;
  /** With `cards`: its app also takes changes of the student's own pages, so the tools of `boards/` are offered. */
  pages?: true;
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
  /** The queue the deck travels in is full (`CARD_QUEUE`): the app hasn't picked up earlier ones. */
  | { kind: "full"; waiting: number }
  /** Other sends or the app changed the link's deck as this one wrote, twice: nothing written, a moment later it may go in. */
  | { kind: "busy" }
  /** Sealed, it would pass the store's cap. */
  | { kind: "tooLarge"; bytes: number; max: number }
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
  | { kind: "tooLarge"; bytes: number; max: number }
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
