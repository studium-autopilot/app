/** Grant storage operations for the D1 connector store. */
import type { ConnectorStore } from "@studium-autopilot/connector";
import { ENDED_TOKENS } from "./d1Janitor";
import { LINK_COLUMNS, NO_CAP, count, grantFrom, linkFrom, type D1Database, type Row } from "./d1StoreRows";
import { countOnDay, dayBinds } from "./dayCount";

type GrantMethods = Pick<
  ConnectorStore,
  | "grantPlaces"
  | "createGrant"
  | "grant"
  | "grantWithLink"
  | "updateTokens"
  | "deleteGrant"
  | "endGrant"
  | "grantsOf"
  | "acknowledge"
>;

export function d1GrantMethods(db: D1Database): GrantMethods {
  const one = (sql: string, ...values: unknown[]) =>
    db
      .prepare(sql)
      .bind(...values)
      .first<Row>();
  const run = async (sql: string, ...values: unknown[]) =>
    (
      await db
        .prepare(sql)
        .bind(...values)
        .run()
    ).meta.changes;
  return {
    async grantPlaces(linkId, max) {
      const row = await one(
        "SELECT (SELECT COUNT(*) FROM grants WHERE link_id = ?1) AS taken, COALESCE((SELECT max_grants FROM links WHERE id = ?1), ?2) AS places",
        linkId,
        max,
      );
      return { taken: count(row?.taken ?? 0), places: count(row?.places ?? max) };
    },
    // The link's row gives both its existence and its places: a link that is gone makes the comparison NULL, which inserts nothing.
    async createGrant(grant, max) {
      const changed = await run(
        `INSERT INTO grants (id, link_id, client_id, client_kind, client_host, resource, scope, created_at, expires_at, refresh_expires_at,
           refreshed_at, acknowledged_at, version, tokens)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?
         WHERE (SELECT COUNT(*) FROM grants WHERE link_id = ?) < (SELECT COALESCE(max_grants, ?) FROM links WHERE id = ?)`,
        grant.id,
        grant.linkId,
        grant.client.id,
        grant.client.kind,
        grant.client.host,
        grant.resource,
        grant.scope,
        grant.createdAt,
        NO_CAP,
        grant.refreshExpiresAt,
        grant.refreshedAt,
        JSON.stringify(grant.tokens),
        grant.linkId,
        max,
        grant.linkId,
      );
      return changed === 1;
    },
    async grant(id) {
      const row = await one("SELECT * FROM grants WHERE id = ?", id);
      return row ? grantFrom(row) : null;
    },
    async grantWithLink(id) {
      const linkColumns = LINK_COLUMNS.map((column) => `l.${column} AS l_${column}`).join(", ");
      const row = await one(
        `SELECT g.*, ${linkColumns} FROM grants g JOIN links l ON l.id = g.link_id WHERE g.id = ?`,
        id,
      );
      return row ? { grant: grantFrom(row), link: linkFrom(row, "l_") } : null;
    },
    async updateTokens(grant, tokens, refreshExpiresAt, now, day) {
      const changed = await run(
        `UPDATE grants SET tokens = ?, refresh_expires_at = ?, refreshed_at = ?, version = version + 1, ${countOnDay("refreshes_today", "refresh_day")}
         WHERE id = ? AND version = ?`,
        JSON.stringify(tokens),
        refreshExpiresAt,
        now,
        ...dayBinds(day),
        grant.id,
        grant.version,
      );
      return changed === 1;
    },
    async deleteGrant(id, linkId) {
      return (await run("DELETE FROM grants WHERE id = ? AND link_id = ?", id, linkId)) > 0;
    },
    async endGrant(id, now) {
      await db.batch([
        db.prepare("DELETE FROM grants WHERE id = ? AND acknowledged_at IS NOT NULL").bind(id),
        db
          .prepare(
            "UPDATE grants SET tokens = ?, ended_at = ?, version = version + 1 WHERE id = ? AND acknowledged_at IS NULL AND ended_at IS NULL",
          )
          .bind(ENDED_TOKENS, now, id),
      ]);
    },
    async grantsOf(linkId) {
      const { results } = await db
        .prepare("SELECT * FROM grants WHERE link_id = ? ORDER BY created_at")
        .bind(linkId)
        .all<Row>();
      return results.map(grantFrom);
    },
    // A tombstone the app showed goes; a live grant is marked once, and a repeat finds it and writes nothing.
    async acknowledge(grantId, linkId, now) {
      const [ended, seen] = await db.batch([
        db.prepare("DELETE FROM grants WHERE id = ? AND link_id = ? AND ended_at IS NOT NULL").bind(grantId, linkId),
        db
          .prepare("UPDATE grants SET acknowledged_at = ? WHERE id = ? AND link_id = ? AND acknowledged_at IS NULL")
          .bind(now, grantId, linkId),
      ]);
      if ((ended?.meta.changes ?? 0) + (seen?.meta.changes ?? 0) > 0) return true;
      return (await one("SELECT 1 AS found FROM grants WHERE id = ? AND link_id = ?", grantId, linkId)) !== null;
    },
  };
}
