/** SQL fragments and row mappers for D1/R2 file-request storage. */
/**
 * The file requests on D1 (`migrations/0012_files.sql`) and their copies in R2 (`r2Files.ts`): docs/connector.md › Files. Every
 * cap is checked by the statement that writes, in one batch (one transaction) with the counts it moves: a request goes in or is
 * woken only while its link's day and everyone's `live` leave room, an upload is claimed only while everyone's uploads of the day
 * and `stored` bytes do, and the counts move only where this call's `mark` stands. A copy's object is named by its claim's mark,
 * so whatever deletes rows deletes the copies those rows named first, then only the rows that still name them, with their row and
 * bytes off the counts in the same transaction: `live` and `stored` count exactly what the table holds, and a row written meanwhile
 * stays with its copy. An object left without its row (R2 failed to delete it) goes at the next hourly sweep. Only with the R2
 * binding, as the text packs (`d1Store`).
 */
import { type FileRequestRecord, type FileState, type FileUnavailable } from "@studium-autopilot/connector";
import { fromBase64 } from "./base64";
import { countOnLatest, roomOnDay } from "./dayCount";
import type { D1Database } from "./d1Store";
import { FILE_KEY_SQL } from "./r2Files";

export type Row = Record<string, unknown>;
export const maybe = (value: unknown) => (value === null || value === undefined ? null : (value as number));

/** Pages of R2's listing one sweep looks through for copies no row names: the table names at most `MAX_WAITING`, a page 1,000. */
export const STRAY_PAGES = 3;

export const requestFrom = (row: Row): FileRequestRecord => ({
  id: row.id as string,
  linkId: row.link_id as string,
  expiresAt: row.expires_at as number,
  pushedAt: row.pushed_at as number,
  sealed: fromBase64(row.request as string),
  state: row.state as FileState,
  reason: (row.reason as FileUnavailable | null) ?? null,
  bytes: maybe(row.bytes),
  answeredAt: maybe(row.answered_at),
  mark: row.mark as string,
});

/**
 * The rows `where` selects off the counts, then deleted, in one transaction: `live` and `stored` stay exact. Called only where a
 * read found such rows; the totals' update writes its row either way. An update of the totals that may find nothing (a stale claim,
 * a release) says `WHERE EXISTS`, so it writes no row then (`fileWrites.test.ts`).
 */
export const deleteCounted = (db: D1Database, where: string, ...values: unknown[]) => [
  db
    .prepare(
      `UPDATE file_totals SET live = live - (SELECT COUNT(*) FROM file_requests WHERE ${where}), stored = stored - (SELECT COALESCE(SUM(bytes), 0) FROM file_requests WHERE ${where})`,
    )
    .bind(...values, ...values),
  db.prepare(`DELETE FROM file_requests WHERE ${where}`).bind(...values),
];

/** Rows whose copy is one of the keys of a JSON array bound to its `?`. */
export const NAMED = `${FILE_KEY_SQL} IN (SELECT value FROM json_each(?))`;

/** The link's count of the request `mark` wrote, on the latest day (`countOnLatest`); its admission is `roomOnDay`. */
export const LINK_COUNT = `UPDATE links SET ${countOnLatest("files_today", "file_day")} WHERE id = ? AND EXISTS (SELECT 1 FROM file_requests WHERE id = ? AND mark = ?)`;
/** A Berlin day as D1 holds it, or null; a day only moves forward, so a later one compares greater. */
export const laterOrSame = (stored: unknown, day: string) => typeof stored === "string" && stored >= day;

/**
 * A wake is due for a request waiting or answered "can't", or claimed `stale` ms ago without becoming a copy (the upload died),
 * woken `again` ms ago or more, not run out, while the link's day has room. Eight `?`.
 */
export const DUE = `id = ? AND link_id = ? AND expires_at > ? AND pushed_at <= ?
  AND (state IN ('waiting', 'unavailable') OR (state = 'claimed' AND answered_at <= ?))
  AND EXISTS (SELECT 1 FROM links WHERE id = ? AND ${roomOnDay("files_today", "file_day")})`;
