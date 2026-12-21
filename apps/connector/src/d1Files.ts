import { d1FileDeviceMethods } from "./d1FilesDevices";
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
import { type FileStore } from "@studium-autopilot/connector";
import { fromBase64, toBase64 } from "./base64";
import { roomOnDay } from "./dayCount";
import type { D1Database } from "./d1Store";
import { fileKey, removeCopies } from "./r2Files";
import { putBody, type R2BucketLike } from "./r2Text";

import { DUE, LINK_COUNT, NAMED, deleteCounted, laterOrSame, requestFrom, type Row } from "./d1FilesRows";

export function d1Files(db: D1Database, bucket: R2BucketLike): FileStore {
  const one = (sql: string, ...values: unknown[]) =>
    db
      .prepare(sql)
      .bind(...values)
      .first<Row>();
  const all = async (sql: string, ...values: unknown[]) =>
    (
      await db
        .prepare(sql)
        .bind(...values)
        .all<Row>()
    ).results;
  const run = async (sql: string, ...values: unknown[]) =>
    (
      await db
        .prepare(sql)
        .bind(...values)
        .run()
    ).meta.changes;
  const marked = "EXISTS (SELECT 1 FROM file_requests WHERE id = ? AND mark = ?)";
  const linkCount = (day: string, linkId: string, id: string, mark: string) =>
    db.prepare(LINK_COUNT).bind(day, day, day, linkId, id, mark);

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
      return laterOrSame(state.file_day, rules.day) && (state.files_today as number) >= rules.perDay
        ? "limited"
        : "full";
    },
    async wake(id, linkId, mark, rules) {
      const binds = [
        id,
        linkId,
        rules.now,
        rules.now - rules.again,
        rules.now - rules.stale,
        linkId,
        rules.day,
        rules.perDay,
      ];
      const [, woken] = await db.batch([
        // A stale claim's bytes go back first, while its row still holds them (only a claim's row does).
        db
          .prepare(
            `UPDATE file_totals SET stored = stored - (SELECT COALESCE(SUM(bytes), 0) FROM file_requests WHERE ${DUE}) WHERE EXISTS (SELECT 1 FROM file_requests WHERE ${DUE} AND bytes IS NOT NULL)`,
          )
          .bind(...binds, ...binds),
        db
          .prepare(
            `UPDATE file_requests SET state = 'waiting', reason = NULL, bytes = NULL, answered_at = NULL, pushed_at = ?, mark = ? WHERE ${DUE}`,
          )
          .bind(rules.now, mark, ...binds),
        linkCount(rules.day, linkId, id, mark),
      ]);
      if (woken?.meta.changes === 1) return "woken";
      // Limited only where the wake was due: one within `again` of the last, or a claim on its way, is early whatever the day says.
      const state = await one(
        "SELECT r.state, r.pushed_at, r.answered_at, l.file_day, l.files_today FROM links l LEFT JOIN file_requests r ON r.id = ? AND r.link_id = l.id WHERE l.id = ?",
        id,
        linkId,
      );
      const open =
        state?.state === "waiting" ||
        state?.state === "unavailable" ||
        (state?.state === "claimed" && (state.answered_at as number) <= rules.now - rules.stale);
      const due = open && (state?.pushed_at as number) <= rules.now - rules.again;
      return due && laterOrSame(state?.file_day, rules.day) && (state?.files_today as number) >= rules.perDay
        ? "limited"
        : "early";
    },
    async unwake(id, linkId, mark, now) {
      await run(
        "UPDATE file_requests SET answered_at = ? WHERE id = ? AND link_id = ? AND mark = ? AND state = 'waiting'",
        now,
        id,
        linkId,
        mark,
      );
    },
    async drop(id, linkId, now) {
      const where = "id = ? AND link_id = ? AND expires_at <= ?";
      return (
        (await removeRows(
          await all(`SELECT id, mark FROM file_requests WHERE ${where}`, id, linkId, now),
          where,
          id,
          linkId,
          now,
        )) !== null
      );
    },
    async waiting(linkId, now) {
      const rows = await all(
        "SELECT id, request, expires_at FROM file_requests WHERE link_id = ? AND state = 'waiting' AND expires_at > ? ORDER BY pushed_at",
        linkId,
        now,
      );
      return rows.map((row) => ({
        id: row.id as string,
        sealed: fromBase64(row.request as string),
        expiresAt: row.expires_at as number,
      }));
    },
    async claim(id, linkId, upload, rules) {
      const [claimed] = await db.batch([
        db
          .prepare(
            `UPDATE file_requests SET state = 'claimed', bytes = ?, answered_at = ?, mark = ?
             WHERE id = ? AND link_id = ? AND state = 'waiting' AND expires_at > ?
               AND EXISTS (SELECT 1 FROM file_totals WHERE (upload_day < ? OR uploads < ?) AND stored + ? <= ?)`,
          )
          .bind(
            upload.bytes,
            upload.now,
            upload.mark,
            id,
            linkId,
            upload.now,
            rules.day,
            rules.perDay,
            upload.bytes,
            rules.maxStored,
          ),
        db
          .prepare(
            `UPDATE file_totals SET stored = stored + ?, uploads = CASE WHEN upload_day >= ? THEN uploads + 1 ELSE 1 END, upload_day = MAX(upload_day, ?)
             WHERE ${marked}`,
          )
          .bind(upload.bytes, rules.day, rules.day, id, upload.mark),
      ]);
      if (claimed?.meta.changes === 1) return "claimed";
      const state = await one(
        "SELECT r.state, r.expires_at, t.* FROM file_totals t LEFT JOIN file_requests r ON r.id = ? AND r.link_id = ?",
        id,
        linkId,
      );
      if (state?.state !== "waiting" || (state.expires_at as number) <= upload.now) return "gone";
      return (state.upload_day as number) >= rules.day && (state.uploads as number) >= rules.perDay ? "spent" : "full";
    },
    put: (id, mark, body) => putBody(bucket, fileKey(id, mark), body),
    async stored(id, linkId, mark, now) {
      return (
        (await run(
          "UPDATE file_requests SET state = 'stored', answered_at = ? WHERE id = ? AND link_id = ? AND mark = ? AND state = 'claimed' AND expires_at > ?",
          now,
          id,
          linkId,
          mark,
          now,
        )) === 1
      );
    },
    async release(id, linkId, mark, now) {
      const removed = await removeCopies(bucket, [fileKey(id, mark)]);
      const claim = "id = ? AND link_id = ? AND mark = ? AND state IN ('claimed', 'stored')";
      await db.batch([
        db
          .prepare(
            `UPDATE file_totals SET stored = stored - (SELECT COALESCE(SUM(bytes), 0) FROM file_requests WHERE ${claim}) WHERE EXISTS (SELECT 1 FROM file_requests WHERE ${claim})`,
          )
          .bind(id, linkId, mark, id, linkId, mark),
        db
          .prepare(
            `UPDATE file_requests SET state = 'unavailable', reason = 'failed', bytes = NULL, answered_at = ? WHERE ${claim}`,
          )
          .bind(now, id, linkId, mark),
      ]);
      return removed;
    },
    async decline(id, linkId, reason, now) {
      return (
        (await run(
          "UPDATE file_requests SET state = 'unavailable', reason = ?, answered_at = ? WHERE id = ? AND link_id = ? AND state = 'waiting' AND expires_at > ?",
          reason,
          now,
          id,
          linkId,
          now,
        )) === 1
      );
    },
    ...d1FileDeviceMethods(db, bucket),
  };
}
