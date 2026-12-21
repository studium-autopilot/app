/**
 * The document sync's `DocumentStore` (packages/uni/src/documents/store.ts) on SQLite: one table per row type, the row as JSON
 * next to its key. Write-through over an in-memory copy loaded once: the sync reads its rows many times per run, and the
 * Unterlagen snapshot is computed from memory after every change. Reads return copies, as the contract asks.
 *
 * `document_state` is the student's row (seen, acknowledged version, new-version flag). The acknowledgment (`seen_at`,
 * `seen_sha`) syncs between the student's devices with its own stamp (`seen_t`, `seen_by`, from the device's one clock); the
 * new-version flag doesn't, each device derives it from its own downloads. The other tables are this device's listing and can be
 * fetched again from ILIAS.
 */
import { type DocumentStore } from "@studium-autopilot/uni";
import { type SyncRow } from "@studium-autopilot/core";

export const copy = <T>(row: T): T => JSON.parse(JSON.stringify(row)) as T;

/** A row as an older app version saved it, without the fields `K`. */
export type Older<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/** An acknowledgment's stamp: when and on which device the student made it (`t` 0: none, or from before syncing). */
export interface SeenStamp {
  t: number;
  by: string;
}

export const NO_STAMP: SeenStamp = { t: 0, by: "" };

export interface StateRow {
  id: string;
  seen_at: number | null;
  seen_sha: string | null;
  new_version: string | null;
  updated_at: number;
  seen_t: number;
  seen_by: string;
}

/** Sync's kind for an acknowledgment (docs/sync.md); its value is `{ seenAt, seenSha }`. */
export const SEEN_KIND = "documentSeen";

/** An acknowledgment as another device's sync file has it. */
export interface SeenRow {
  id: string;
  seenAt: number;
  seenSha: string | null;
  t: number;
  by: string;
}

export interface SqlDocumentStore extends DocumentStore {
  /** Drops every row (signing out, leaving demo mode). */
  clear(): Promise<void>;
  /**
   * The acknowledgments of documents this device lists, as sync rows. One of a document the device no longer lists (gone from
   * ILIAS, or signed out) isn't passed on, so it can't come back between devices forever.
   */
  seenRows(): SyncRow[];
  /**
   * Another device's acknowledgment, where it wins over the one this device holds (as sync rows do: the stamp, then the
   * device), listed or not: the document reads as seen here too. A new version this device found goes when that is the version
   * acknowledged. A document not listed yet keeps it for its first listing. Says whether it was taken.
   */
  applySeen(row: SeenRow): Promise<boolean>;
}

export const seenRow = (id: string, seen: { seenAt: number; seenSha: string | null }, stamp: SeenStamp): SyncRow => ({
  kind: SEEN_KIND,
  key: id,
  value: JSON.stringify({ seenAt: seen.seenAt, seenSha: seen.seenSha }),
  t: stamp.t,
  device: stamp.by,
  deleted: false,
});

/**
 * `stamper` stamps a change of a document's acknowledgment; without one (tests of the store alone) it keeps time 0. A write that
 * carries the acknowledgment it read (`putState`'s `from`) keeps the one held now with its stamp: for a successor the newer of
 * its predecessor's and one another device made of the successor before this device listed it. Where that isn't what the caller
 * read, a new version this device found goes when the kept acknowledgment is of the version on disk, as in `applySeen`.
 */
