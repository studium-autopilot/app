/** D1 statement/database interfaces and SQL row mappers for the connector store. */
/**
 * The connector's store on D1 (`migrations/0001_connector.sql`). Every rule that must hold when two requests meet is one SQL
 * statement: a code is taken with `DELETE … RETURNING` (one caller gets it), a grant is inserted only while its link exists and
 * has fewer grants than its own `max_grants` or else `max`, a link only while fewer than `maxLinks` exist and a registered client
 * only while fewer than the day's cap registered (`d1Clients.ts`; `totals`, a one-row count kept beside the tables),
 * tokens are written only if the grant's version is still the one read. A request makes at most a handful of queries, far below
 * D1's 50.
 */
import type {
  ClientInfo,
  ClientKind,
  FileKind,
  GrantRecord,
  GrantTokens,
  LinkRecord,
  PairingRecord,
} from "@studium-autopilot/connector";
import { fromBase64 } from "./base64";

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  /** `size_after`: the database's size in bytes after the statement. */
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; meta?: { size_after?: number } }>;
  run(): Promise<{ meta: { changes: number } }>;
}

/** The part of Cloudflare's `D1Database` the store uses. */
export interface D1Database {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<{ meta: { changes: number } }[]>;
}

export type Row = Record<string, unknown>;
export const text = (value: unknown) => value as string;
export const count = (value: unknown) => value as number;
export const maybe = (value: unknown) => (value === null || value === undefined ? null : (value as number));

export const linkFrom = (row: Row, prefix = ""): LinkRecord => ({
  id: text(row[`${prefix}id`]),
  credentialHash: text(row[`${prefix}credential_hash`]),
  createdAt: count(row[`${prefix}created_at`]),
  pairedAt: count(row[`${prefix}paired_at`]),
  codeDay: (row[`${prefix}code_day`] as string | null) ?? null,
  codesToday: count(row[`${prefix}codes_today`]),
  seenAt: count(row[`${prefix}seen_at`]),
  snapshot: typeof row[`${prefix}snapshot`] === "string" ? fromBase64(text(row[`${prefix}snapshot`])) : null,
  uploadedAt: maybe(row[`${prefix}uploaded_at`]),
  checkedAt: maybe(row[`${prefix}checked_at`]),
  uploadDay: (row[`${prefix}upload_day`] as string | null) ?? null,
  uploadsToday: count(row[`${prefix}uploads_today`]),
  lastUploadAt: maybe(row[`${prefix}last_upload_at`]),
  decks: row[`${prefix}decks`] === 1,
  // One column for what the plan inbox may carry (`planLevel`), so no migration for a new level. A Worker before a level reads it as
  // no plan until the app's next call, which writes the one it knows: a rollback loses the new kind, for a moment the plan.
  plan: planOf(row[`${prefix}plan`]) >= 1,
  deletes: planOf(row[`${prefix}plan`]) >= 2,
  cards: planOf(row[`${prefix}plan`]) >= 3,
  pages: planOf(row[`${prefix}plan`]) === 4,
  textAt: maybe(row[`${prefix}text_at`]),
  textBytes: maybe(row[`${prefix}text_bytes`]),
  textDay: (row[`${prefix}text_day`] as string | null | undefined) ?? null,
  textsToday: (row[`${prefix}texts_today`] as number | undefined) ?? 0,
  cardsAt: maybe(row[`${prefix}cards_at`]),
  cardsBytes: maybe(row[`${prefix}cards_bytes`]),
  cardsDay: (row[`${prefix}cards_day`] as string | null | undefined) ?? null,
  cardsToday: (row[`${prefix}cards_today`] as number | undefined) ?? 0,
  maxGrants: maybe(row[`${prefix}max_grants`]),
  fileKind: (row[`${prefix}file_kind`] as FileKind | null | undefined) ?? null,
  filePush: typeof row[`${prefix}file_push`] === "string" ? fromBase64(text(row[`${prefix}file_push`])) : null,
  fileAt: maybe(row[`${prefix}file_at`]),
  fileDay: (row[`${prefix}file_day`] as string | null | undefined) ?? null,
  filesToday: (row[`${prefix}files_today`] as number | undefined) ?? 0,
});

/**
 * `grants.expires_at` once held a cap of 90 days. Grants now end only when unused (`refresh_expires_at`); the column stays because
 * migrations only add (docs/connector.md › Deploying), and holds a time no clock reaches, so a version rolled back to keeps no cap.
 */
export const NO_CAP = Number.MAX_SAFE_INTEGER;

export const clientFrom = (row: Row): ClientInfo => ({
  id: text(row.client_id),
  kind: text(row.client_kind) as ClientKind,
  host: text(row.client_host),
});

export const grantFrom = (row: Row): GrantRecord => ({
  id: text(row.id),
  linkId: text(row.link_id),
  client: clientFrom(row),
  resource: text(row.resource),
  scope: text(row.scope),
  createdAt: count(row.created_at),
  refreshExpiresAt: count(row.refresh_expires_at),
  refreshedAt: count(row.refreshed_at),
  acknowledgedAt: maybe(row.acknowledged_at),
  endedAt: maybe(row.ended_at),
  version: count(row.version),
  refreshDay: (row.refresh_day as string | null) ?? null,
  refreshesToday: count(row.refreshes_today),
  tokens: JSON.parse(text(row.tokens)) as GrantTokens,
});

/**
 * The `plan` column: 0 none, 1 the app applies Lernplan changes, 2 those may also delete decks (`LinkRecord.deletes`), 3 also add
 * decks and change cards (`LinkRecord.cards`), 4 also save the student's own pages (`LinkRecord.pages`).
 */
export function planLevel(plan: boolean, deletes: boolean, cards: boolean, pages: boolean): number {
  if (!plan) return 0;
  if (!deletes) return 1;
  if (!cards) return 2;
  return pages ? 4 : 3;
}
/** A stored level this Worker knows; a newer one's reads as none. */
const planOf = (value: unknown): number => (typeof value === "number" && value <= 4 ? value : 0);

export const LINK_COLUMNS = [
  "id",
  "credential_hash",
  "created_at",
  "paired_at",
  "code_day",
  "codes_today",
  "seen_at",
  "snapshot",
  "uploaded_at",
  "checked_at",
  "upload_day",
  "uploads_today",
  "last_upload_at",
  "decks",
  "plan",
  "text_at",
  "text_bytes",
  "text_day",
  "texts_today",
  "cards_at",
  "cards_bytes",
  "cards_day",
  "cards_today",
  "max_grants",
  "file_kind",
  "file_push",
  "file_at",
  "file_day",
  "files_today",
];

/**
 * `texts`: the R2 bucket of the text packs and the files' copies; without it the store keeps neither (docs/connector.md
 * text, › Files).
 */
export const pairingFrom = (row: Row): PairingRecord => ({
  linkId: text(row.link_id),
  key: text(row.wrapped),
  expiresAt: count(row.expires_at),
});
