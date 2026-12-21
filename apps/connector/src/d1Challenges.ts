/**
 * A link's used challenge (`migrations/0009_used_challenges.sql`): the link an attestation made has its challenge's id, and the
 * mark keeps that id taken until the challenge runs out, so deleting the link doesn't free the attestation to make another.
 * Written in the batch that inserts the link, so of two requests with one attestation one gets it. A mark there already stays as
 * it is: of requests racing with one body, the others' inserts do nothing, and `wasUsed` answers them, not a D1 error. Their
 * batches commit, so every statement there writes only where no mark is (the link count's too, `d1Store.ts`) or is idempotent.
 */
import type { D1Database, D1Statement } from "./d1Store";

/** A condition (one value, the id) for the link's insert: its challenge wasn't used. */
export const UNUSED = "NOT EXISTS (SELECT 1 FROM used_challenges WHERE id = ?)";

/** The statements that clear the marks run out and mark `id` used until `until`, where its link went in. */
export const markUsed = (db: D1Database, id: string, until: number, now: number): D1Statement[] => [
  db.prepare("DELETE FROM used_challenges WHERE expires_at < ?").bind(now),
  db
    .prepare(
      "INSERT INTO used_challenges (id, expires_at) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM links WHERE id = ?) ON CONFLICT (id) DO NOTHING",
    )
    .bind(id, until, id),
];

export const wasUsed = async (db: D1Database, id: string): Promise<boolean> =>
  (await db.prepare("SELECT 1 AS used FROM used_challenges WHERE id = ?").bind(id).first()) !== null;
