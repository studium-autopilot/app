/**
 * The pack stores (docs/connector.md): the link row's columns in D1 (`migrations/0005_text.sql`, `0013_cards.sql`) and the objects
 * in R2 (`r2Packs.ts`), the documents' text and the cards alike. An upload is claimed by one statement that checks the limits as it
 * writes, so of many uploads at once one writes; the object follows. The same transaction counts it with every link's uploads of
 * the day (`r2_writes`), first and only if the link may upload, so asking over and over counts once. Only with the R2 binding:
 * without it the store has neither (`d1Store`).
 */
import type { PackStore, TextStore } from "@studium-autopilot/connector";
import { countOnDay, dayBinds } from "./dayCount";
import type { D1Database } from "./d1Store";
import { listKeys, packKey, r2PackObjects, removeKeys, type PackName, type R2BucketLike } from "./r2Packs";

const runner =
  (db: D1Database) =>
  async (sql: string, ...values: unknown[]) =>
    (
      await db
        .prepare(sql)
        .bind(...values)
        .run()
    ).meta.changes;

const PACKS: readonly PackName[] = ["text", "cards"];
/** The column that counts the day's uploads: 0005 named the text's in the plural. */
const TODAY: Readonly<Record<PackName, string>> = { text: "texts_today", cards: "cards_today" };

export function d1Packs(db: D1Database, bucket: R2BucketLike, name: PackName): PackStore {
  const objects = r2PackObjects(bucket, name);
  const run = runner(db);
  const [at, size, day, today] = [`${name}_at`, `${name}_bytes`, `${name}_day`, TODAY[name]];
  return {
    async claim(linkId, bytes, now, limits, all) {
      const may = `id = ? AND (${at} IS NULL OR ${at} <= ?) AND (${day} IS NOT ? OR ${today} < ?)`;
      const own = [linkId, now - limits.every, limits.day, limits.perDay];
      const [, claimed] = await db.batch([
        // One past `max` says the day is full; there it stays.
        db
          .prepare(
            `INSERT INTO r2_writes (day, writes) SELECT ?, 1 FROM links WHERE ${may}
             ON CONFLICT (day) DO UPDATE SET writes = writes + 1 WHERE writes <= ?`,
          )
          .bind(all.day, ...own, all.max),
        db
          .prepare(
            `UPDATE links SET ${at} = ?, ${size} = ?, ${countOnDay(today, day)}
             WHERE ${may} AND (SELECT writes FROM r2_writes WHERE day = ?) <= ?`,
          )
          .bind(now, bytes, ...dayBinds(limits.day), ...own, all.day, all.max),
      ]);
      return claimed?.meta.changes === 1;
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
  return {
    ...d1Packs(db, bucket, "text"),
    // One statement: of many isolates asking at once, none takes past `max`.
    reserveReads: async (day, reads, max) =>
      (await run(
        `INSERT INTO r2_reads (day, reads) SELECT ?, ? WHERE ? <= ?
         ON CONFLICT (day) DO UPDATE SET reads = reads + excluded.reads WHERE reads + excluded.reads <= ?`,
        day,
        reads,
        reads,
        max,
        max,
      )) === 1,
  };
}

/** Pages listed of each kind a night: as many keys as two and a half times the links there may be (`maxLinks`). */
const STRAY_PAGES = 5;

/**
 * `ConnectorStore.removeStrayPacks`. An object is written only once its row names it and no id is given twice, so a key without
 * a row is one nobody can read again. One query, whatever the pages: the cron has 50.
 */
export async function removeStrayPacks(db: D1Database, bucket: R2BucketLike): Promise<number | null> {
  const keys: string[] = [];
  for (const name of PACKS) {
    let cursor: string | null = null;
    for (let page = 0; page < STRAY_PAGES; page++) {
      const listed = await listKeys(bucket, packKey(name, ""), cursor);
      if (listed === null) return null;
      keys.push(...listed.keys);
      cursor = listed.cursor;
      if (cursor === null) break;
    }
  }
  if (keys.length === 0) return 0;
  const { results } = await db
    .prepare(
      "SELECT value AS key FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM links WHERE id = substr(value, instr(value, '/') + 1))",
    )
    .bind(JSON.stringify(keys))
    .all<{ key: string }>();
  const strays = results.map((row) => row.key);
  return (await removeKeys(bucket, strays)) ? strays.length : null;
}
