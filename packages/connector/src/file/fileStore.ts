/**
 * What the store keeps for `get_document` (docs/connector.md › Files), and the interface to it: the Worker keeps the requests in
 * D1 and the copies the devices sent in R2 (`apps/connector/src/d1Files.ts`). Nothing here is readable without K: a request names
 * its document only sealed, a copy is sealed, the device's push address too. The rows decide, and every limit is checked by the
 * statement that writes; a write that must happen only for the request that made a row finds it by the random `mark` it wrote.
 */
import type { PassedBody } from "../store";

/** How the link's app takes a request: woken by APNs (iOS) or FCM (Android), or when it comes to the front (Windows). */
export type FileKind = "apns" | "fcm" | "desktop";
export const FILE_KINDS: readonly FileKind[] = ["apns", "fcm", "desktop"];

/** Why the device can't send a file it was asked for (`POST /v1/files/<id>/unavailable`); the app names the closest. */
export const FILE_UNAVAILABLE = [
  "not_downloaded",
  "too_large",
  "needs_vpn",
  "unknown_document",
  "bad_pages",
  "unsupported_type",
  "device_locked",
  "failed",
] as const;
export type FileUnavailable = (typeof FILE_UNAVAILABLE)[number];

export type FileState = "waiting" | "claimed" | "stored" | "unavailable";

/** An assistant's request for a file, and the device's answer to it. */
export interface FileRequestRecord {
  /** `fileRequestId`: the same for the same document and pages of a link, so a copy serves the next ask within its hour. */
  id: string;
  linkId: string;
  /** When the request and its copy go (`COPY_MS` after it was asked). */
  expiresAt: number;
  /** When the device was last woken for it (for a device that isn't woken: when it was asked). */
  pushedAt: number;
  /** `sealFileRequest`'s blob: the document and its pages. */
  sealed: Uint8Array;
  state: FileState;
  /** The device's reason, while `unavailable`. */
  reason: FileUnavailable | null;
  /** The sealed copy's length, from the upload's claim on. */
  bytes: number | null;
  /** When the device claimed, stored or declined it; while `waiting`, when its last wake's push didn't go out (`unwake`), else null. */
  answeredAt: number | null;
  /** The last write's random mark; a copy's is its claim's, which names its object, so a copy is never mistaken for another. */
  mark: string;
}

/** A request as the device lists it: what to open with K, and until when it may answer. */
export type FileRequestEntry = Pick<FileRequestRecord, "id" | "sealed" | "expiresAt">;

/** What the link's app registered: how it is woken and where (sealed under K by the app; none for `desktop`, or not known yet). */
export interface FileDevice {
  kind: FileKind;
  push: Uint8Array | null;
}

/** A day's count and its cap; `day` as the caller counts it (a Berlin date for a link, days since 1970 for everyone's). */
export interface DayRule<Day> {
  day: Day;
  perDay: number;
}

export interface FileStore {
  /** The link's request, or null; one that ran out is returned as it is, for the caller to `drop`. */
  get(id: string, linkId: string): Promise<FileRequestRecord | null>;
  /**
   * Writes a new request as `waiting` and counts it as one of the link's `perDay` on `day` and one of the `maxWaiting` everyone's
   * requests may hold at once, all checked by the statement that writes. `exists`: a row of that id is there (another call made it
   * a moment before); `limited`: the link's day; `full`: everyone's; `gone`: the link.
   */
  ask(
    request: Pick<FileRequestRecord, "id" | "linkId" | "sealed" | "expiresAt" | "mark">,
    rules: DayRule<string> & { now: number; maxWaiting: number },
  ): Promise<"asked" | "exists" | "limited" | "full" | "gone">;
  /**
   * The request waits again, and its device is to be woken: for a request `waiting` or `unavailable`, or claimed `stale` ms ago
   * without becoming a copy (its upload died; its bytes are given back), woken `again` ms ago or more and not run out, counted as
   * one of the link's `perDay` on `day`. `early`: nothing to do (woken less than `again` ago, or the device answers it now);
   * `limited`: the link's day. So every upload a device makes takes a request or a wake of one, each counted.
   */
  wake(
    id: string,
    linkId: string,
    mark: string,
    rules: DayRule<string> & { now: number; again: number; stale: number },
  ): Promise<"woken" | "early" | "limited">;
  /**
   * The wake that `mark` took (its `ask` or `wake`) didn't reach the device: the request, still `waiting`, is marked given back
   * (`answeredAt` = `now`), so a call that shared the wake stops waiting for a device nobody woke. The wake's time stays: the next
   * wake, counted like any, is due `again` after it, and a call before then answers without one. A later wake's mark leaves it
   * alone.
   */
  unwake(id: string, linkId: string, mark: string, now: number): Promise<void>;
  /** Deletes a request that ran out by `now`, its copy first; false when the platform failed (then the row stays). */
  drop(id: string, linkId: string, now: number): Promise<boolean>;
  /** The link's waiting requests that haven't run out, oldest first. */
  waiting(linkId: string, now: number): Promise<FileRequestEntry[]>;
  /**
   * Claims a waiting request for an upload of `bytes`, counted as one of the `perDay` uploads of `day` for everyone and its bytes
   * against the `maxStored` everyone's copies may hold, by the statement that writes. `gone`: no such request waits (another
   * link's, run out, answered, claimed); `spent`: the day's uploads; `full`: no room until older copies go (`evict`).
   */
  claim(
    id: string,
    linkId: string,
    upload: { bytes: number; mark: string; now: number },
    rules: DayRule<number> & { maxStored: number },
  ): Promise<"claimed" | "gone" | "spent" | "full">;
  /** Writes the copy of the claim `mark` made; false when the platform refused it (a body shorter or longer than its length, a storage failure). */
  put(id: string, mark: string, body: PassedBody): Promise<boolean>;
  /** The claim `mark` made is stored now; false when its request went meanwhile (its link deleted, run out, swept, evicted). */
  stored(id: string, linkId: string, mark: string, now: number): Promise<boolean>;
  /**
   * The copy the claim `mark` made failed (its upload, or it doesn't open under K): the copy goes, its bytes are given back, and the
   * request is answered `failed` (another try takes a wake). False when R2 didn't delete the copy: then it goes at the next hourly
   * sweep.
   */
  release(id: string, linkId: string, mark: string, now: number): Promise<boolean>;
  /** The device can't send it; false when no such request waits. */
  decline(id: string, linkId: string, reason: FileUnavailable, now: number): Promise<boolean>;
  /** Deletes the oldest stored copies, at least `bytes` of them or all there are, with their requests; false when the platform failed. */
  evict(bytes: number): Promise<boolean>;
  /** The copy the claim `mark` made, of the length it named; null when there is none. */
  read(id: string, mark: string, bytes: number): Promise<Uint8Array | null>;
  /**
   * Sets the link's device, `every` ms or more after its last change, checked as it writes: `same` when nothing changes (nothing
   * written), `limited` when it changed less than `every` ago, `gone` when the link is.
   */
  register(
    linkId: string,
    device: FileDevice,
    now: number,
    every: number,
  ): Promise<"set" | "same" | "limited" | "gone">;
  /**
   * The link takes no requests any more (its app said so, or a build without files was installed). With `seen`, only while the
   * registration is still that one: a build without files ends the registration its call read, never one an updated app made
   * since. Writes only when it did.
   */
  unregister(linkId: string, seen?: FileDevice): Promise<void>;
  /** The push service said the address `push` is gone: the link keeps its kind and waits for a new address. */
  forgetPush(linkId: string, push: Uint8Array): Promise<void>;
  /**
   * The link's requests and copies, copies first (Alle trennen und löschen); false when the platform failed, then all stay. One
   * written or claimed while it runs stays with its copy for the hourly sweep: the link's credentials go with the link.
   */
  removeOf(linkId: string): Promise<boolean>;
  /**
   * The hourly sweep: requests that ran out by `now`, copies first, then copies no row names any more; how many requests went.
   * Null when the platform failed (the rows stay for the next run).
   */
  sweep(now: number): Promise<number | null>;
}
