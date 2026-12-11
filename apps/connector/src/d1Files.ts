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
import { type FileRequestRecord, type FileStore, type FileState, type FileUnavailable } from "@studium-autopilot/connector";
import { fromBase64, toBase64 } from "./base64";
import { countOnLatest, roomOnDay } from "./dayCount";
import type { D1Database } from "./d1Store";
import { FILE_KEY_SQL, fileKey, listCopies, removeCopies } from "./r2Files";
import { putBody, type R2BucketLike } from "./r2Text";

type Row = Record<string, unknown>;
const maybe = (value: unknown) => (value === null || value === undefined ? null : (value as number));

/** Pages of R2's listing one sweep looks through for copies no row names: the table names at most `MAX_WAITING`, a page 1,000. */
const STRAY_PAGES = 3;

const requestFrom = (row: Row): FileRequestRecord => ({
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
const deleteCounted = (db: D1Database, where: string, ...values: unknown[]) => [
  db
    .prepare(`UPDATE file_totals SET live = live - (SELECT COUNT(*) FROM file_requests WHERE ${where}), stored = stored - (SELECT COALESCE(SUM(bytes), 0) FROM file_requests WHERE ${where})`)
    .bind(...values, ...values),
  db.prepare(`DELETE FROM file_requests WHERE ${where}`).bind(...values),
];

/** Rows whose copy is one of the keys of a JSON array bound to its `?`. */
const NAMED = `${FILE_KEY_SQL} IN (SELECT value FROM json_each(?))`;

/** The link's count of the request `mark` wrote, on the latest day (`countOnLatest`); its admission is `roomOnDay`. */
const LINK_COUNT = `UPDATE links SET ${countOnLatest("files_today", "file_day")} WHERE id = ? AND EXISTS (SELECT 1 FROM file_requests WHERE id = ? AND mark = ?)`;
/** A Berlin day as D1 holds it, or null; a day only moves forward, so a later one compares greater. */
const laterOrSame = (stored: unknown, day: string) => typeof stored === "string" && stored >= day;

/**
 * A wake is due for a request waiting or answered "can't", or claimed `stale` ms ago without becoming a copy (the upload died),
 * woken `again` ms ago or more, not run out, while the link's day has room. Eight `?`.
 */
const DUE = `id = ? AND link_id = ? AND expires_at > ? AND pushed_at <= ?
  AND (state IN ('waiting', 'unavailable') OR (state = 'claimed' AND answered_at <= ?))
  AND EXISTS (SELECT 1 FROM links WHERE id = ? AND ${roomOnDay("files_today", "file_day")})`;

export function d1Files(db: D1Database, bucket: R2BucketLike): FileStore {
  const one = (sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values).first<Row>();
  const all = async (sql: string, ...values: unknown[]) => (await db.prepare(sql).bind(...values).all<Row>()).results;
  const run = async (sql: string, ...values: unknown[]) => (await db.prepare(sql).bind(...values).run()).meta.changes;
  const marked = "EXISTS (SELECT 1 FROM file_requests WHERE id = ? AND mark = ?)";
  const linkCount = (day: string, linkId: string, id: string, mark: string) => db.prepare(LINK_COUNT).bind(day, day, day, linkId, id, mark);

  /**
   * Deletes `rows` (each with `id` and `mark`, as a read of `where` found them): their copies first, then those of them `where`
   * still selects and that still name the same copy, so a request written or claimed since stays with its copy. How many went;
   * null when R2 failed (then every row stays).
   */
  async function removeRows(rows: readonly Row[], where: string, ...values: unknown[]): Promise<number | null> {
    if (rows.length === 0) return 0;
    const keys = rows.map((row) => fileKey(row.id as string, row.mark as string));
    if (!(await removeCopies(bucket, keys))) return null;
    const [, deleted] = await db.batch(deleteCounted(db, `${where} AND ${NAMED}`, ...values, JSON.stringify(keys)));
    return deleted?.meta.changes ?? 0;
  }

  /** Copies no claim or stored copy names any more (R2 failed to delete them with their row): deleted. */
  async function removeStrays(): Promise<boolean> {
    let cursor: string | null = null;
    for (let page = 0; page < STRAY_PAGES; page++) {
      const listed = await listCopies(bucket, cursor);
      if (listed === null) return false;
      if (listed.keys.length > 0) {
        const named = await all(`SELECT ${FILE_KEY_SQL} AS key FROM file_requests WHERE state IN ('claimed', 'stored') AND ${NAMED}`, JSON.stringify(listed.keys));
        const owned = new Set(named.map((row) => row.key as string));
        if (!(await removeCopies(bucket, listed.keys.filter((key) => !owned.has(key))))) return false;
      }
      if (listed.cursor === null) return true;
      cursor = listed.cursor;
    }
    return true;
  }

  return {
    async get(id, linkId) {
      const row = await one("SELECT * FROM file_requests WHERE id = ? AND link_id = ?", id, linkId);
      return row ? requestFrom(row) : null;
    },
    async ask({ id, linkId, sealed, expiresAt, mark }, rules) {
      const [inserted] = await db.batch([
        db
          .prepare(
            `INSERT INTO file_requests (id, link_id, expires_at, pushed_at, request, state, mark)
             SELECT ?, l.id, ?, ?, ?, 'waiting', ? FROM links l, file_totals t
             WHERE l.id = ? AND ${roomOnDay("l.files_today", "l.file_day")} AND t.live < ?
             ON CONFLICT (id) DO NOTHING`,
          )
          .bind(id, expiresAt, rules.now, toBase64(sealed), mark, linkId, rules.day, rules.perDay, rules.maxWaiting),
        linkCount(rules.day, linkId, id, mark),
        db.prepare(`UPDATE file_totals SET live = live + 1 WHERE ${marked}`).bind(id, mark),
      ]);
      if (inserted?.meta.changes === 1) return "asked";
      const state = await one(
        "SELECT (SELECT 1 FROM file_requests WHERE id = ?) AS found, l.id AS link, l.file_day, l.files_today, t.live FROM file_totals t LEFT JOIN links l ON l.id = ?",
        id,
        linkId,
      );
      if (state?.found === 1) return "exists";
      if (state?.link === null || state?.link === undefined) return "gone";
      return laterOrSame(state.file_day, rules.day) && (state.files_today as number) >= rules.perDay ? "limited" : "full";
    },
    async wake(id, linkId, mark, rules) {
      const binds = [id, linkId, rules.now, rules.now - rules.again, rules.now - rules.stale, linkId, rules.day, rules.perDay];
      const [, woken] = await db.batch([
        // A stale claim's bytes go back first, while its row still holds them (only a claim's row does).
        db
          .prepare(`UPDATE file_totals SET stored = stored - (SELECT COALESCE(SUM(bytes), 0) FROM file_requests WHERE ${DUE}) WHERE EXISTS (SELECT 1 FROM file_requests WHERE ${DUE} AND bytes IS NOT NULL)`)
          .bind(...binds, ...binds),
        db.prepare(`UPDATE file_requests SET state = 'waiting', reason = NULL, bytes = NULL, answered_at = NULL, pushed_at = ?, mark = ? WHERE ${DUE}`).bind(rules.now, mark, ...binds),
        linkCount(rules.day, linkId, id, mark),
      ]);
      if (woken?.meta.changes === 1) return "woken";
      // Limited only where the wake was due: one within `again` of the last, or a claim on its way, is early whatever the day says.
      const state = await one(
        "SELECT r.state, r.pushed_at, r.answered_at, l.file_day, l.files_today FROM links l LEFT JOIN file_requests r ON r.id = ? AND r.link_id = l.id WHERE l.id = ?",
        id,
        linkId,
      );
      const open = state?.state === "waiting" || state?.state === "unavailable" || (state?.state === "claimed" && (state.answered_at as number) <= rules.now - rules.stale);
      const due = open && (state?.pushed_at as number) <= rules.now - rules.again;
      return due && laterOrSame(state?.file_day, rules.day) && (state?.files_today as number) >= rules.perDay ? "limited" : "early";
    },
    async unwake(id, linkId, mark, now) {
      await run("UPDATE file_requests SET answered_at = ? WHERE id = ? AND link_id = ? AND mark = ? AND state = 'waiting'", now, id, linkId, mark);
    },
    async drop(id, linkId, now) {
      const where = "id = ? AND link_id = ? AND expires_at <= ?";
      return (await removeRows(await all(`SELECT id, mark FROM file_requests WHERE ${where}`, id, linkId, now), where, id, linkId, now)) !== null;
    },
    async waiting(linkId, now) {
      const rows = await all("SELECT id, request, expires_at FROM file_requests WHERE link_id = ? AND state = 'waiting' AND expires_at > ? ORDER BY pushed_at", linkId, now);
      return rows.map((row) => ({ id: row.id as string, sealed: fromBase64(row.request as string), expiresAt: row.expires_at as number }));
    },
    async claim(id, linkId, upload, rules) {
      const [claimed] = await db.batch([
        db
          .prepare(
            `UPDATE file_requests SET state = 'claimed', bytes = ?, answered_at = ?, mark = ?
             WHERE id = ? AND link_id = ? AND state = 'waiting' AND expires_at > ?
               AND EXISTS (SELECT 1 FROM file_totals WHERE (upload_day < ? OR uploads < ?) AND stored + ? <= ?)`,
          )
          .bind(upload.bytes, upload.now, upload.mark, id, linkId, upload.now, rules.day, rules.perDay, upload.bytes, rules.maxStored),
        db
          .prepare(
            `UPDATE file_totals SET stored = stored + ?, uploads = CASE WHEN upload_day >= ? THEN uploads + 1 ELSE 1 END, upload_day = MAX(upload_day, ?)
             WHERE ${marked}`,
          )
          .bind(upload.bytes, rules.day, rules.day, id, upload.mark),
      ]);
      if (claimed?.meta.changes === 1) return "claimed";
      const state = await one("SELECT r.state, r.expires_at, t.* FROM file_totals t LEFT JOIN file_requests r ON r.id = ? AND r.link_id = ?", id, linkId);
      if (state?.state !== "waiting" || (state.expires_at as number) <= upload.now) return "gone";
      return (state.upload_day as number) >= rules.day && (state.uploads as number) >= rules.perDay ? "spent" : "full";
    },
    put: (id, mark, body) => putBody(bucket, fileKey(id, mark), body),
    async stored(id, linkId, mark, now) {
      return (await run("UPDATE file_requests SET state = 'stored', answered_at = ? WHERE id = ? AND link_id = ? AND mark = ? AND state = 'claimed' AND expires_at > ?", now, id, linkId, mark, now)) === 1;
    },
    async release(id, linkId, mark, now) {
      const removed = await removeCopies(bucket, [fileKey(id, mark)]);
      const claim = "id = ? AND link_id = ? AND mark = ? AND state IN ('claimed', 'stored')";
      await db.batch([
        db
          .prepare(`UPDATE file_totals SET stored = stored - (SELECT COALESCE(SUM(bytes), 0) FROM file_requests WHERE ${claim}) WHERE EXISTS (SELECT 1 FROM file_requests WHERE ${claim})`)
          .bind(id, linkId, mark, id, linkId, mark),
        db.prepare(`UPDATE file_requests SET state = 'unavailable', reason = 'failed', bytes = NULL, answered_at = ? WHERE ${claim}`).bind(now, id, linkId, mark),
      ]);
      return removed;
    },
    async decline(id, linkId, reason, now) {
      return (await run("UPDATE file_requests SET state = 'unavailable', reason = ?, answered_at = ? WHERE id = ? AND link_id = ? AND state = 'waiting' AND expires_at > ?", reason, now, id, linkId, now)) === 1;
    },
    async evict(bytes) {
      // The oldest copies until `bytes` of them: each with the bytes of those before it, as many as that takes.
      const oldest = await all(
        "SELECT id, mark FROM (SELECT id, mark, SUM(bytes) OVER (ORDER BY answered_at, id) - bytes AS before FROM file_requests WHERE state = 'stored') WHERE before < ?",
        bytes,
      );
      return (await removeRows(oldest, "state = 'stored'")) !== null;
    },
    async read(id, mark, bytes) {
      try {
        const object = await bucket.get(fileKey(id, mark));
        if (object === null || typeof object.arrayBuffer !== "function" || object.size !== bytes) return null;
        return new Uint8Array(await object.arrayBuffer());
      } catch {
        return null;
      }
    },
    async register(linkId, device, now, every) {
      const push = device.push === null ? null : toBase64(device.push);
      const changed = await run(
        "UPDATE links SET file_kind = ?, file_push = ?, file_at = ? WHERE id = ? AND (file_kind IS NOT ? OR file_push IS NOT ?) AND (file_at IS NULL OR file_at <= ?)",
        device.kind, push, now, linkId, device.kind, push, now - every,
      );
      if (changed === 1) return "set";
      const link = await one("SELECT file_kind, file_push FROM links WHERE id = ?", linkId);
      if (link === null) return "gone";
      return link.file_kind === device.kind && (link.file_push ?? null) === push ? "same" : "limited";
    },
    async unregister(linkId, seen) {
      if (seen === undefined) await run("UPDATE links SET file_kind = NULL, file_push = NULL WHERE id = ? AND file_kind IS NOT NULL", linkId);
      else await run("UPDATE links SET file_kind = NULL, file_push = NULL WHERE id = ? AND file_kind = ? AND file_push IS ?", linkId, seen.kind, seen.push === null ? null : toBase64(seen.push));
    },
    async forgetPush(linkId, push) {
      await run("UPDATE links SET file_push = NULL WHERE id = ? AND file_push = ?", linkId, toBase64(push));
    },
    async removeOf(linkId) {
      return (await removeRows(await all("SELECT id, mark FROM file_requests WHERE link_id = ?", linkId), "link_id = ?", linkId)) !== null;
    },
    async sweep(now) {
      const deleted = await removeRows(await all("SELECT id, mark FROM file_requests WHERE expires_at <= ?", now), "expires_at <= ?", now);
      return deleted === null || !(await removeStrays()) ? null : deleted;
    },
  };
}
