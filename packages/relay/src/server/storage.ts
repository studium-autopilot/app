/**
 * What the relay's server needs of its storage, as two small interfaces: the part of Cloudflare's D1 it uses (the Worker passes
 * the `RELAY` binding, the fake sql.js) and a bucket of sealed bodies (the Worker R2's `SYNC` through `apps/connector`, the fake
 * memory). Statements are read with `all`, `run` and `batch` only, never `first`, so every answer carries D1's `meta`: the rows it
 * read and wrote are what the relay's budget counts (docs/relay.md › Rows).
 */

/** What D1 says a statement did; `rows_read` and `rows_written` are absent where the database doesn't count them (the fake). */
export interface RelayMeta {
  changes: number;
  rows_read?: number;
  rows_written?: number;
}

export type RelayValue = string | number | null;

export interface RelayStatement {
  bind(...values: RelayValue[]): RelayStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; meta: RelayMeta }>;
  run(): Promise<{ meta: RelayMeta }>;
}

/** A batch runs as one transaction, its statements in order; a statement's `results` hold what it returned. */
export interface RelayDb {
  prepare(sql: string): RelayStatement;
  batch(statements: RelayStatement[]): Promise<{ results?: unknown[]; meta: RelayMeta }[]>;
}

/** An object in the bucket: its body as the platform streams it, its size and the version its upload claimed. */
export interface StoredBody {
  body: unknown;
  size: number;
  version: number | null;
}

export interface ListedObject {
  key: string;
  /** When R2 took it, ms since the epoch. */
  uploaded: number;
}

export interface RelayBucket {
  /**
   * Stores `body` (the request's stream, unread) under `key` with `version` beside it. It must be exactly `length` bytes and have
   * arrived by `until` (the claim's deadline, on the relay's clock); otherwise nothing is stored and the answer is false, and
   * nothing lands after `until`. Never throws.
   */
  put(key: string, body: unknown, length: number, version: number, until: number): Promise<boolean>;
  get(key: string): Promise<StoredBody | null>;
  /** Deletes up to 1,000 keys at once; a key that isn't there is fine. */
  delete(keys: readonly string[]): Promise<void>;
  list(options: { cursor: string | null; limit: number }): Promise<{ objects: ListedObject[]; cursor: string | null }>;
}

/**
 * The object of `path`'s version `version` in `space`: keys name their space, so a space's objects are found from D1's rows alone,
 * and each version has its own key, so an upload never replaces the body of the version a listing still names: the confirm
 * deletes the version it superseded, a release only its own claim's.
 */
export const objectKey = (space: string, path: string, version: number): string => `${space}/${path}/${version}`;

/**
 * `sql` with the first `values` bound, as many as its highest `?N` asks for: the statements of one batch share a numbering, and
 * D1 refuses more values than a statement takes.
 */
export function bound(db: RelayDb, sql: string, values: readonly RelayValue[]): RelayStatement {
  const highest = Math.max(0, ...Array.from(sql.matchAll(/\?(\d+)/g), (match) => Number(match[1])));
  return db.prepare(sql).bind(...values.slice(0, highest));
}

/** The rows of a statement read with `all`. */
export async function rowsOf<T>(statement: RelayStatement): Promise<T[]> {
  return (await statement.all<T>()).results;
}
