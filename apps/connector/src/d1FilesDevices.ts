/** Device push-registration, R2 eviction, and sweep operations for D1/R2 file storage. */
import type { FileStore } from "@studium-autopilot/connector";
import { toBase64 } from "./base64";
import type { D1Database } from "./d1Store";
import { deleteCounted, NAMED, STRAY_PAGES, type Row } from "./d1FilesRows";
import { FILE_KEY_SQL, fileKey, listCopies, removeCopies } from "./r2Files";
import type { R2BucketLike } from "./r2Packs";

type FileDeviceMethods = Pick<
  FileStore,
  "evict" | "read" | "register" | "unregister" | "forgetPush" | "removeOf" | "sweep"
>;

export function d1FileDeviceMethods(db: D1Database, bucket: R2BucketLike): FileDeviceMethods {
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
        const named = await all(
          `SELECT ${FILE_KEY_SQL} AS key FROM file_requests WHERE state IN ('claimed', 'stored') AND ${NAMED}`,
          JSON.stringify(listed.keys),
        );
        const owned = new Set(named.map((row) => row.key as string));
        if (
          !(await removeCopies(
            bucket,
            listed.keys.filter((key) => !owned.has(key)),
          ))
        )
          return false;
      }
      if (listed.cursor === null) return true;
      cursor = listed.cursor;
    }
    return true;
  }

  return {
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
        device.kind,
        push,
        now,
        linkId,
        device.kind,
        push,
        now - every,
      );
      if (changed === 1) return "set";
      const link = await one("SELECT file_kind, file_push FROM links WHERE id = ?", linkId);
      if (link === null) return "gone";
      return link.file_kind === device.kind && (link.file_push ?? null) === push ? "same" : "limited";
    },
    async unregister(linkId, seen) {
      if (seen === undefined)
        await run("UPDATE links SET file_kind = NULL, file_push = NULL WHERE id = ? AND file_kind IS NOT NULL", linkId);
      else
        await run(
          "UPDATE links SET file_kind = NULL, file_push = NULL WHERE id = ? AND file_kind = ? AND file_push IS ?",
          linkId,
          seen.kind,
          seen.push === null ? null : toBase64(seen.push),
        );
    },
    async forgetPush(linkId, push) {
      await run("UPDATE links SET file_push = NULL WHERE id = ? AND file_push = ?", linkId, toBase64(push));
    },
    async removeOf(linkId) {
      return (
        (await removeRows(
          await all("SELECT id, mark FROM file_requests WHERE link_id = ?", linkId),
          "link_id = ?",
          linkId,
        )) !== null
      );
    },
    async sweep(now) {
      const deleted = await removeRows(
        await all("SELECT id, mark FROM file_requests WHERE expires_at <= ?", now),
        "expires_at <= ?",
        now,
      );
      return deleted === null || !(await removeStrays()) ? null : deleted;
    },
  };
}
