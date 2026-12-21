/**
 * The text store (docs/connector.md › Document text): the link row's columns in D1 (`migrations/0005_text.sql`) and the objects in
 * R2 (`r2Text.ts`). An upload is claimed by one statement that checks the limits as it writes, so of many uploads at once one
 * writes; the object follows. Only with the R2 binding: without it the store has no text (`d1Store`).
 */
import type { TextStore } from "@studium-autopilot/connector";
import { countOnDay, dayBinds } from "./dayCount";
import type { D1Database } from "./d1Store";
import { r2TextObjects, type R2BucketLike } from "./r2Text";

export function d1Text(db: D1Database, bucket: R2BucketLike): TextStore {
  const objects = r2TextObjects(bucket);
  const run = async (sql: string, ...values: unknown[]) =>
    (
      await db
        .prepare(sql)
        .bind(...values)
        .run()
    ).meta.changes;
  return {
    async claim(linkId, bytes, now, limits) {
      const changed = await run(
        `UPDATE links SET text_at = ?, text_bytes = ?, ${countOnDay("texts_today", "text_day")}
         WHERE id = ? AND (text_at IS NULL OR text_at <= ?) AND (text_day IS NOT ? OR texts_today < ?)`,
        now,
        bytes,
        ...dayBinds(limits.day),
        linkId,
        now - limits.every,
        limits.day,
        limits.perDay,
      );
      return changed === 1;
    },
    put: objects.put,
    get: objects.get,
    // Only a row that names a pack writes: a repeated delete costs nothing.
    async clear(linkId) {
      await run("UPDATE links SET text_at = NULL, text_bytes = NULL WHERE id = ? AND text_at IS NOT NULL", linkId);
    },
    remove: objects.remove,
    // One statement: of many isolates asking at once, none takes past `max`.
    async reserveReads(day, reads, max) {
      const changed = await run(
        `INSERT INTO r2_reads (day, reads) SELECT ?, ? WHERE ? <= ?
         ON CONFLICT (day) DO UPDATE SET reads = reads + excluded.reads WHERE reads + excluded.reads <= ?`,
        day,
        reads,
        reads,
        max,
        max,
      );
      return changed === 1;
    },
  };
}
