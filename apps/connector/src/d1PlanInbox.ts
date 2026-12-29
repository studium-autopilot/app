/**
 * The plan inbox on D1 (`migrations/0004_plan_inbox.sql`): the sealed changes assistants sent a link, within its app's caps
 * (`QueueCaps`). Every rule of a write is
 * checked by the statement that writes it, as the deck inbox's are (`d1Inbox.ts`): the grant is live and the link's, the day's
 * writes are below the cap, and with this change the link's changes that haven't run out stay within the count and the sealed
 * bytes. D1 runs a batch as one transaction, so of many writes at once only those the caps leave room for go in. The count of the
 * day's writes is raised only when this request's change went in, and its day only moves forward. Bytes are `sealed_bytes`, the
 * blob's length before base64 (`PlanInboxState.bytes`). A write first deletes the link's changes that ran out, so what a link
 * keeps on disk is the caps' worth whether the daily janitor runs or not. The app is shown a change only from a grant the student
 * acknowledged that hasn't ended; a tombstone's changes stay unseen and go with it.
 */
import type { PlanInboxStore, PlanRecord, PlanStoreEntry } from "@studium-autopilot/connector";
import { fromBase64, toBase64 } from "./base64";
import type { D1Database } from "./d1Store";

type Row = Record<string, unknown>;

const entryFrom = (row: Row): PlanStoreEntry => ({
  id: row.id as string,
  grantId: row.grant_id as string,
  sentAt: row.sent_at as number,
  expiresAt: row.expires_at as number,
});
const changeFrom = (row: Row, linkId: string): PlanRecord => ({
  ...entryFrom(row),
  linkId,
  sealed: fromBase64(row.change as string),
});

/** The `cards` column: what a change needs of the app that takes it, or an app takes: 0 the Lernplan, 1 cards too, 2 own pages too. */
const kindLevel = ({ cards, pages }: { cards?: boolean; pages?: boolean }): number => (pages ? 2 : cards ? 1 : 0);

/** Served: a change of a grant the student acknowledged and that hasn't ended, not run out; oldest first (the rowid breaks ties). */
const SERVED =
  "FROM plan_inbox p JOIN grants g ON g.id = p.grant_id WHERE p.link_id = ? AND g.acknowledged_at IS NOT NULL AND g.ended_at IS NULL AND p.expires_at > ?";
const OLDEST_FIRST = "ORDER BY p.sent_at, p.rowid";

export function d1PlanInbox(db: D1Database): PlanInboxStore {
  return {
    async state(linkId, grantId, day, now) {
      const row = await db
        .prepare(
          `SELECT CASE WHEN l.plan_day = ? THEN l.plan_changes_today ELSE 0 END AS sent_today,
             EXISTS (SELECT 1 FROM grants WHERE id = ? AND link_id = l.id AND ended_at IS NULL) AS live,
             w.waiting, w.bytes, o.id, o.grant_id, o.sent_at, o.expires_at, o.change
           FROM links l
           JOIN (SELECT COUNT(*) AS waiting, COALESCE(SUM(sealed_bytes), 0) AS bytes FROM plan_inbox WHERE link_id = ? AND expires_at > ?) w
           LEFT JOIN (SELECT id, grant_id, sent_at, expires_at, change FROM plan_inbox WHERE link_id = ? AND grant_id = ? AND expires_at > ?
             ORDER BY sent_at DESC, rowid DESC LIMIT 1) o
           WHERE l.id = ?`,
        )
        .bind(day, grantId, linkId, now, linkId, grantId, now, linkId)
        .first<Row>();
      if (row === null) return null;
      return {
        own: typeof row.id === "string" ? { ...entryFrom(row), sealed: fromBase64(row.change as string) } : null,
        waiting: row.waiting as number,
        bytes: row.bytes as number,
        sentToday: row.sent_today as number,
        grantLive: row.live === 1,
      };
    },
    // 4 rows: the change with its two index rows (the key, the grant), and the day's count; 1 more for each change of the link
    // that ran out, which the janitor would otherwise delete. Changes that ran out count toward no cap, so without that delete a
    // link would keep the caps' worth that waits beside every week's that ran out, as long as the janitor doesn't run. A write
    // stamped with an earlier day than the link's (read before midnight, committed after another write of the new day) is refused,
    // so the day's count never goes back to an old day; the writer reads again and writes on the new one.
    async put(change, rules) {
      const [, inserted] = await db.batch([
        db.prepare("DELETE FROM plan_inbox WHERE link_id = ? AND expires_at <= ?").bind(change.linkId, rules.now),
        db
          .prepare(
            `INSERT INTO plan_inbox (link_id, id, grant_id, sent_at, expires_at, change, sealed_bytes, cards)
             SELECT l.id, ?, g.id, ?, ?, ?, ?, ? FROM grants g JOIN links l ON l.id = g.link_id
             WHERE g.id = ? AND l.id = ? AND g.ended_at IS NULL
               AND (l.plan_day IS NULL OR l.plan_day < ? OR (l.plan_day = ? AND l.plan_changes_today < ?))
               AND (SELECT COUNT(*) FROM plan_inbox WHERE link_id = l.id AND expires_at > ?) < ?
               AND (SELECT COALESCE(SUM(sealed_bytes), 0) FROM plan_inbox WHERE link_id = l.id AND expires_at > ?) + ? <= ?`,
          )
          .bind(
            change.id,
            change.sentAt,
            change.expiresAt,
            toBase64(change.sealed),
            change.sealed.length,
            kindLevel(change),
            change.grantId,
            change.linkId,
            rules.day,
            rules.day,
            rules.perDay,
            rules.now,
            rules.maxEntries,
            rules.now,
            change.sealed.length,
            rules.maxBytes,
          ),
        db
          .prepare(
            `UPDATE links SET plan_changes_today = CASE WHEN plan_day = ? THEN plan_changes_today + 1 ELSE 1 END, plan_day = MAX(COALESCE(plan_day, ?), ?)
             WHERE id = ? AND EXISTS (SELECT 1 FROM plan_inbox WHERE link_id = ? AND id = ?)`,
          )
          .bind(rules.day, rules.day, rules.day, change.linkId, change.linkId, change.id),
      ]);
      return inserted?.meta.changes === 1;
    },
    // What the app's reader takes, whatever waits: more entries, or a larger one, it reads as a broken answer, and one with cards
    // an app before them would delete unapplied.
    async listed(linkId, now, caps) {
      const { results } = await db
        .prepare(
          `SELECT p.id, p.grant_id, p.sent_at, p.expires_at ${SERVED} AND p.sealed_bytes <= ? AND p.cards <= ? ${OLDEST_FIRST} LIMIT ?`,
        )
        .bind(linkId, now, caps.each, kindLevel(caps), caps.entries)
        .all<Row>();
      return results.map(entryFrom);
    },
    async served(id, linkId, now) {
      const row = await db
        .prepare(`SELECT p.id, p.grant_id, p.sent_at, p.expires_at, p.change ${SERVED} AND p.id = ?`)
        .bind(linkId, now, id)
        .first<Row>();
      return row === null ? null : changeFrom(row, linkId);
    },
    async remove(id, linkId) {
      return (
        (await db.prepare("DELETE FROM plan_inbox WHERE link_id = ? AND id = ?").bind(linkId, id).run()).meta.changes >
        0
      );
    },
    async deleteExpired(now) {
      return (await db.prepare("DELETE FROM plan_inbox WHERE expires_at <= ?").bind(now).run()).meta.changes;
    },
  };
}
