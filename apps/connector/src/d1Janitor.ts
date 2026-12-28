/**
 * The janitor's statements on D1 (`app/janitor.ts` decides when they run): hourly, the codes, approvals and registered clients that ran out;
 * daily, besides those, the grants and links nobody ended, after the links' packs (`staleLinks`). Each is one batch, so of
 * the counts it keeps in `totals` none drifts from its table.
 */
import type { ConnectorStore, SweepCutoffs } from "@studium-autopilot/connector";
import { expiredApprovals } from "./d1Approvals";
import { recountClients } from "./d1Clients";
import type { D1Database } from "./d1Store";
import type { PackName } from "./r2Packs";

/** A tombstone's tokens: none, so no hash matches and no K is left. */
export const ENDED_TOKENS = JSON.stringify({ access: [], refresh: [], redeemed: null, issued: [] });

/**
 * The links with a text or card pack the daily sweep deletes (`sweep` below, the same conditions): not seen since `unseenSince`, or paired
 * before `unpairedSince` without a grant that outlives the sweep (an acknowledged grant that ran out goes in it; one never
 * acknowledged stays as a tombstone, and keeps its link). A link without a pack has no object to delete first.
 */
const STALE_LINKS = `SELECT id FROM links WHERE (text_at IS NOT NULL OR cards_at IS NOT NULL) AND (seen_at <= ?1 OR (paired_at <= ?2 AND id NOT IN (
  SELECT link_id FROM grants WHERE NOT (refresh_expires_at <= ?3 AND acknowledged_at IS NOT NULL))))`;

/** SQL that forgets a pack stored by `?2` and leaves a later one; both columns read the row as it was. */
const forgetPack = (pack: PackName) =>
  `${pack}_at = CASE WHEN ${pack}_at > ?2 THEN ${pack}_at END, ${pack}_bytes = CASE WHEN ${pack}_at > ?2 THEN ${pack}_bytes END`;

export function d1Janitor(
  db: D1Database,
): Pick<ConnectorStore, "deleteExpired" | "sweep"> & { staleLinks(cutoffs: SweepCutoffs): Promise<string[]> } {
  const changes = (result: { meta: { changes: number } } | undefined) => result?.meta.changes ?? 0;
  return {
    async staleLinks(cutoffs) {
      const { results } = await db
        .prepare(STALE_LINKS)
        .bind(cutoffs.unseenSince, cutoffs.unpairedSince, cutoffs.now)
        .all<{ id: string }>();
      return results.map((row) => row.id);
    },
    async deleteExpired(cutoffs) {
      const [pending, approvals, clients] = await db.batch([
        db.prepare("DELETE FROM pending WHERE expires_at <= ?").bind(cutoffs.now),
        expiredApprovals(db, cutoffs.now),
        db
          .prepare("DELETE FROM clients WHERE created_at <= ? AND id NOT IN (SELECT client_id FROM grants)")
          .bind(cutoffs.unusedClientsSince),
        recountClients(db),
      ]);
      return { pending: changes(pending) + changes(approvals), clients: changes(clients) };
    },
    async sweep(cutoffs) {
      // Deleting a link deletes its grants and pending rows with it (foreign keys, on in D1). A grant that ran out before the app
      // acknowledged it becomes a tombstone (`endGrant`), and the link stays with it. A link whose pack couldn't be deleted
      // stays for the next run (`keep`).
      const keep = JSON.stringify(cutoffs.keep ?? []);
      // First: a link whose packs the janitor deleted but which was seen since, so it stays, names none (unless it uploaded anew).
      const removed = JSON.stringify(cutoffs.packsRemoved ?? []);
      const [, pending, approvals, ended, grants, links, clients] = await db.batch([
        db
          .prepare(
            `UPDATE links SET ${forgetPack("text")}, ${forgetPack("cards")} WHERE id IN (SELECT value FROM json_each(?1))`,
          )
          .bind(removed, cutoffs.now),
        db.prepare("DELETE FROM pending WHERE expires_at <= ?").bind(cutoffs.now),
        expiredApprovals(db, cutoffs.now),
        db
          .prepare(
            "UPDATE grants SET tokens = ?, ended_at = ?, version = version + 1 WHERE refresh_expires_at <= ? AND acknowledged_at IS NULL AND ended_at IS NULL",
          )
          .bind(ENDED_TOKENS, cutoffs.now, cutoffs.now),
        db
          .prepare("DELETE FROM grants WHERE refresh_expires_at <= ? AND acknowledged_at IS NOT NULL")
          .bind(cutoffs.now),
        // One statement for both reasons, as the packs' above: the cron has 50 for the connector and the relay together.
        db
          .prepare(
            `DELETE FROM links WHERE id NOT IN (SELECT value FROM json_each(?1))
               AND (seen_at <= ?2 OR (paired_at <= ?3 AND id NOT IN (SELECT link_id FROM grants)))`,
          )
          .bind(keep, cutoffs.unseenSince, cutoffs.unpairedSince),
        db
          .prepare("DELETE FROM clients WHERE created_at <= ? AND id NOT IN (SELECT client_id FROM grants)")
          .bind(cutoffs.unusedClientsSince),
        // Once a night the link count is taken afresh (a row read per link), so it can't drift from the table.
        db.prepare("UPDATE totals SET links = (SELECT COUNT(*) FROM links)"),
        recountClients(db),
      ]);
      return {
        pending: changes(pending) + changes(approvals),
        grants: changes(ended) + changes(grants),
        links: changes(links),
        clients: changes(clients),
      };
    },
  };
}
