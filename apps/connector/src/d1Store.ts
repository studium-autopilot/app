import { d1GrantMethods } from "./d1StoreGrants";
/**
 * The connector's store on D1 (`migrations/0001_connector.sql`). Every rule that must hold when two requests meet is one SQL
 * statement: a code is taken with `DELETE … RETURNING` (one caller gets it), a grant is inserted only while its link exists and
 * has fewer grants than its own `max_grants` or else `max`, a link only while fewer than `maxLinks` exist and a registered client
 * only while fewer than the day's cap registered (`d1Clients.ts`; `totals`, a one-row count kept beside the tables),
 * tokens are written only if the grant's version is still the one read. A request makes at most a handful of queries, far below
 * D1's 50.
 */
import type { AuthorizationCodeRecord, ConnectorStore } from "@studium-autopilot/connector";
import { toBase64 } from "./base64";
import { d1Approvals } from "./d1Approvals";
import { markUsed, UNUSED, wasUsed } from "./d1Challenges";
import { d1Clients } from "./d1Clients";
import { d1Files } from "./d1Files";
import { d1Janitor } from "./d1Janitor";
import { countOnDay, dayBinds } from "./dayCount";
import { d1Inbox } from "./d1Inbox";
import { d1PlanInbox } from "./d1PlanInbox";
import { d1Packs, d1Text, removeStrayPacks } from "./d1Packs";
import type { R2BucketLike } from "./r2Packs";

import { count, linkFrom, pairingFrom, planLevel, text, type D1Database, type Row } from "./d1StoreRows";
export type { D1Database, D1Statement } from "./d1StoreRows";

export function d1Store(db: D1Database, texts?: R2BucketLike): ConnectorStore {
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
  const { staleLinks, deleteExpired, sweep } = d1Janitor(db);

  return {
    ...d1Clients(db),
    approvals: d1Approvals(db),
    inbox: d1Inbox(db),
    plans: d1PlanInbox(db),
    // The janitor asks for the links whose packs go first only where there are packs.
    ...(texts
      ? {
          text: d1Text(db, texts),
          cards: d1Packs(db, texts, "cards"),
          staleLinks,
          removeStrayPacks: () => removeStrayPacks(db, texts),
          files: d1Files(db, texts),
        }
      : {}),
    deleteExpired,
    sweep,
    async usage() {
      const { results, meta } = await db.prepare("SELECT links FROM totals").all<Row>();
      return {
        links: count(results[0]?.links ?? 0),
        bytes: typeof meta?.size_after === "number" ? meta.size_after : null,
      };
    },
    // The day's count rides on the update that already keeps the link count: no row more. Its day only moves forward, as the
    // registrations' does.
    // A link through `open` also counts, and stops at, its own day's cap on the same row (`openPerDay`; 0 for any other link). An
    // attested one's challenge is marked used (`d1Challenges.ts`). The count needs the link and no mark: the mark goes in after it,
    // so of requests racing with one body only the one whose link went in counts, the others' batches finding the mark it wrote.
    async createLink({ id, credentialHash, now, decks, plan, deletes, cards, pages, challengeUntil }, caps) {
      const open = caps.openPerDay === undefined ? 0 : 1;
      const [inserted] = await db.batch([
        db
          .prepare(
            `INSERT INTO links (id, credential_hash, created_at, paired_at, seen_at, decks, plan) SELECT ?, ?, ?, ?, ?, ?, ? FROM totals
             WHERE links < ? AND (CASE WHEN link_day >= ? THEN links_today ELSE 0 END) < ?
               AND (? = 0 OR (CASE WHEN open_link_day >= ? THEN open_links_today ELSE 0 END) < ?) AND ${UNUSED}`,
          )
          .bind(
            id,
            credentialHash,
            now,
            now,
            now,
            decks ? 1 : 0,
            planLevel(plan ?? false, deletes ?? false, cards ?? false, pages ?? false),
            caps.max,
            caps.day,
            caps.perDay,
            open,
            caps.day,
            caps.openPerDay ?? 0,
            id,
          ),
        db
          .prepare(
            `UPDATE totals SET links = links + 1,
               links_today = CASE WHEN link_day = ? THEN links_today + 1 WHEN link_day < ? THEN 1 ELSE links_today END,
               link_day = MAX(link_day, ?),
               open_links_today = CASE WHEN ? = 0 THEN open_links_today WHEN open_link_day = ? THEN open_links_today + 1
                 WHEN open_link_day < ? THEN 1 ELSE open_links_today END,
               open_link_day = CASE WHEN ? = 0 THEN open_link_day ELSE MAX(open_link_day, ?) END
             WHERE EXISTS (SELECT 1 FROM links WHERE id = ?) AND ${UNUSED}`,
          )
          .bind(caps.day, caps.day, caps.day, open, caps.day, caps.day, open, caps.day, id, id),
        ...(challengeUntil === undefined ? [] : markUsed(db, id, challengeUntil, now)),
      ]);
      if (inserted?.meta.changes === 1) return "created";
      if (challengeUntil !== undefined && (await wasUsed(db, id))) return "used";
      const totals = await one("SELECT links, link_day, links_today FROM totals");
      if (count(totals?.links) >= caps.max) return "full";
      return count(totals?.link_day) >= caps.day && count(totals?.links_today) >= caps.perDay
        ? "today"
        : open
          ? "open_today"
          : "today";
    },
    async link(id) {
      const row = await one("SELECT * FROM links WHERE id = ?", id);
      return row ? linkFrom(row) : null;
    },
    // The limits are the update's condition, as `putPairing`'s are the insert's: of many uploads at once one writes.
    async saveSnapshot(linkId, sealed, now, limits) {
      const changed = await run(
        `UPDATE links SET snapshot = ?, uploaded_at = ?, checked_at = ?, seen_at = ?, last_upload_at = ?, ${countOnDay("uploads_today", "upload_day")}
         WHERE id = ? AND (last_upload_at IS NULL OR last_upload_at <= ?) AND (upload_day IS NOT ? OR uploads_today < ?)`,
        toBase64(sealed),
        now,
        now,
        now,
        now,
        ...dayBinds(limits.day),
        linkId,
        now - limits.every,
        limits.day,
        limits.perDay,
      );
      return changed === 1;
    },
    async checked(linkId, now, every) {
      await run(
        "UPDATE links SET checked_at = ?, seen_at = ? WHERE id = ? AND (checked_at IS NULL OR checked_at <= ?)",
        now,
        now,
        linkId,
        now - every,
      );
    },
    async announceDecks(linkId, on) {
      await run("UPDATE links SET decks = ? WHERE id = ? AND decks != ?", on ? 1 : 0, linkId, on ? 1 : 0);
    },
    async announcePlan(linkId, on, deletes, cards, pages) {
      const level = planLevel(on, deletes, cards, pages);
      await run("UPDATE links SET plan = ? WHERE id = ? AND plan != ?", level, linkId, level);
    },
    async deleteLink(linkId) {
      await db.batch([
        db.prepare("DELETE FROM pending WHERE link_id = ?").bind(linkId),
        db.prepare("DELETE FROM grants WHERE link_id = ?").bind(linkId),
        db.prepare("UPDATE totals SET links = links - (SELECT COUNT(*) FROM links WHERE id = ?)").bind(linkId),
        db.prepare("DELETE FROM links WHERE id = ?").bind(linkId),
      ]);
    },

    // The insert checks the limits and that the link exists (deleted meanwhile by "Alle trennen", its row would fail the foreign
    // key); the rest runs only if this request's row went in, so of many requests at once one gets a code and the others write
    // nothing. The link's other pairing code goes, and its authorization codes that ran out: a link holds a handful of codes.
    async putPairing(lookup, pairing, now, limits) {
      const [inserted] = await db.batch([
        db
          .prepare(
            `INSERT INTO pending (key, kind, link_id, expires_at, data, wrapped) SELECT ?, 'pairing', id, ?, '{}', ? FROM links
             WHERE id = ? AND (code_day IS NULL OR paired_at <= ?) AND (code_day IS NOT ? OR codes_today < ?)`,
          )
          .bind(lookup, pairing.expiresAt, pairing.key, pairing.linkId, now - limits.every, limits.day, limits.perDay),
        db
          .prepare(
            "DELETE FROM pending WHERE link_id = ? AND key <> ? AND (kind = 'pairing' OR expires_at <= ?) AND EXISTS (SELECT 1 FROM pending WHERE key = ?)",
          )
          .bind(pairing.linkId, lookup, now, lookup),
        db
          .prepare(
            `UPDATE links SET paired_at = ?, ${countOnDay("codes_today", "code_day")}
             WHERE id = ? AND EXISTS (SELECT 1 FROM pending WHERE key = ?)`,
          )
          .bind(now, ...dayBinds(limits.day), pairing.linkId, lookup),
      ]);
      return inserted?.meta.changes === 1;
    },
    async pairing(lookup, now) {
      const row = await one(
        "SELECT link_id, wrapped, expires_at FROM pending WHERE key = ? AND kind = 'pairing' AND expires_at > ?",
        lookup,
        now,
      );
      return row ? pairingFrom(row) : null;
    },
    async takePairing(lookup, now) {
      const row = await one(
        "DELETE FROM pending WHERE key = ? AND kind = 'pairing' AND expires_at > ? RETURNING link_id, wrapped, expires_at",
        lookup,
        now,
      );
      return row ? pairingFrom(row) : null;
    },

    async putAuthorizationCode(key, code) {
      const { linkId, key: wrapped, expiresAt, ...data } = code;
      const changed = await run(
        "INSERT INTO pending (key, kind, link_id, expires_at, data, wrapped) SELECT ?, 'authorization', id, ?, ?, ? FROM links WHERE id = ?",
        key,
        expiresAt,
        JSON.stringify(data),
        wrapped,
        linkId,
      );
      return changed === 1;
    },
    async takeAuthorizationCode(key) {
      const row = await one(
        "DELETE FROM pending WHERE key = ? AND kind = 'authorization' RETURNING link_id, expires_at, data, wrapped",
        key,
      );
      if (!row) return null;
      return {
        ...(JSON.parse(text(row.data)) as object),
        linkId: text(row.link_id),
        key: text(row.wrapped),
        expiresAt: count(row.expires_at),
      } as AuthorizationCodeRecord;
    },

    // A link that is gone has no grants and the default places: the pairing code it left can't be taken either.
    ...d1GrantMethods(db),
  };
}
