/**
 * The pack stores (docs/connector.md): the link row's columns in D1 (`migrations/0005_text.sql`, `0013_cards.sql`) and the objects
 * in R2 (`r2Packs.ts`), the documents' text and the cards alike. An upload is claimed by one statement that checks the limits as it
 * writes, so of many uploads at once one writes; the object follows. Only with the R2 binding: without it the store has neither
 * (`d1Store`).
 */
import type { PackStore, TextStore } from "@studium-autopilot/connector";
import { countOnDay, dayBinds } from "./dayCount";
import type { D1Database } from "./d1Store";
import { r2PackObjects, type PackName, type R2BucketLike } from "./r2Packs";

const runner =
  (db: D1Database) =>
  async (sql: string, ...values: unknown[]) =>
    (
      await db
        .prepare(sql)
        .bind(...values)
        .run()
    ).meta.changes;

/** The column that counts the day's uploads: 0005 named the text's in the plural. */
const TODAY: Readonly<Record<PackName, string>> = { text: "texts_today", cards: "cards_today" };

export function d1Packs(db: D1Database, bucket: R2BucketLike, name: PackName): PackStore {
  const objects = r2PackObjects(bucket, name);
  const run = runner(db);
  const [at, size, day, today] = [`${name}_at`, `${name}_bytes`, `${name}_day`, TODAY[name]];
  return {
    async claim(linkId, bytes, now, limits) {
      const changed = await run(
        `UPDATE links SET ${at} = ?, ${size} = ?, ${countOnDay(today, day)}
         WHERE id = ? AND (${at} IS NULL OR ${at} <= ?) AND (${day} IS NOT ? OR ${today} < ?)`,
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
      await run(`UPDATE links SET ${at} = NULL, ${size} = NULL WHERE id = ? AND ${at} IS NOT NULL`, linkId);
    },
    remove: objects.remove,
  };
}

export function d1Text(db: D1Database, bucket: R2BucketLike): TextStore {
  const run = runner(db);
  // One statement: of many isolates asking at once, none takes past `max`.
  const reserve = async (
    table: "r2_reads" | "r2_writes",
    column: "reads" | "writes",
    day: number,
    n: number,
    max: number,
  ) =>
    (await run(
      `INSERT INTO ${table} (day, ${column}) SELECT ?, ? WHERE ? <= ?
       ON CONFLICT (day) DO UPDATE SET ${column} = ${column} + excluded.${column} WHERE ${column} + excluded.${column} <= ?`,
      day,
      n,
      n,
      max,
      max,
    )) === 1;
  return {
    ...d1Packs(db, bucket, "text"),
    reserveReads: (day, reads, max) => reserve("r2_reads", "reads", day, reads, max),
    reserveWrite: (day, max) => reserve("r2_writes", "writes", day, 1, max),
  };
}
