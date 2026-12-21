/**
 * The inbox on D1 (`migrations/0003_inbox.sql`): one sealed deck per link. Every rule of a send is checked by the statement that
 * writes it, as the uploads' are (`d1Store.ts`): the grant is live and the link's, the day's sends are below the cap, and the link
 * has no deck, one that ran out, or the sender's own that the sender asked to replace (by the id it compared). The count of the
 * day's sends is raised only when this request's deck went in, and its day only moves forward: a send stamped with an earlier day
 * than the link's (read before midnight, committed after a send of the new day) is refused, and the sender reads again. The app is shown a deck only from a grant the student
 * acknowledged; a tombstone's deck stays unseen and goes with it. A send reads the deck's digest and sealed title, never its blob.
 */
import type { DeckEntry, DeckRecord, InboxStore, WaitingDeck } from "@studium-autopilot/connector";
import { fromBase64, toBase64 } from "./base64";
import type { D1Database } from "./d1Store";

type Row = Record<string, unknown>;

const entryFrom = (row: Row): DeckEntry => ({
  id: row.id as string,
  grantId: row.grant_id as string,
  sentAt: row.sent_at as number,
  expiresAt: row.expires_at as number,
});
const deckFrom = (row: Row, linkId: string): DeckRecord => ({
  ...entryFrom(row),
  linkId,
  sealed: fromBase64(row.deck as string),
});
const waitingFrom = (row: Row): WaitingDeck => ({
  ...entryFrom(row),
  digest: fromBase64(row.digest as string),
  title: fromBase64(row.sealed_title as string),
});

/** Served: a deck of a grant the student acknowledged, not run out. */
const SERVED =
  "FROM inbox i JOIN grants g ON g.id = i.grant_id WHERE i.link_id = ? AND g.acknowledged_at IS NOT NULL AND g.ended_at IS NULL AND i.expires_at > ?";

export function d1Inbox(db: D1Database): InboxStore {
  return {
    async state(linkId, grantId, day) {
      const row = await db
        .prepare(
          `SELECT CASE WHEN l.deck_day = ? THEN l.decks_today ELSE 0 END AS sent_today,
             EXISTS (SELECT 1 FROM grants WHERE id = ? AND link_id = l.id AND ended_at IS NULL) AS live,
             i.id, i.grant_id, i.sent_at, i.expires_at, i.digest, i.sealed_title
           FROM links l LEFT JOIN inbox i ON i.link_id = l.id WHERE l.id = ?`,
        )
        .bind(day, grantId, linkId)
        .first<Row>();
      if (row === null) return null;
      return {
        sentToday: row.sent_today as number,
        grantLive: row.live === 1,
        waiting: typeof row.id === "string" ? waitingFrom(row) : null,
      };
    },
    // A new deck, or one in the place of a deck that ran out, is the insert; the sender's own replacement is an update that leaves
    // grant_id alone, so its index row isn't written again (2 rows, not 3). Both carry the same conditions.
    async put(deck, rules) {
      const [sealed, digest, title] = [toBase64(deck.sealed), toBase64(deck.digest), toBase64(deck.title)];
      const [inserted, replaced] = await db.batch([
        db
          .prepare(
            `INSERT INTO inbox (link_id, id, grant_id, sent_at, expires_at, deck, digest, sealed_title)
             SELECT l.id, ?, g.id, ?, ?, ?, ?, ? FROM grants g JOIN links l ON l.id = g.link_id
             WHERE g.id = ? AND l.id = ? AND g.ended_at IS NULL AND (l.deck_day IS NULL OR l.deck_day < ? OR (l.deck_day = ? AND l.decks_today < ?))
             ON CONFLICT (link_id) DO UPDATE SET id = excluded.id, grant_id = excluded.grant_id, sent_at = excluded.sent_at,
               expires_at = excluded.expires_at, deck = excluded.deck, digest = excluded.digest, sealed_title = excluded.sealed_title
             WHERE inbox.expires_at <= ?`,
          )
          .bind(
            deck.id,
            deck.sentAt,
            deck.expiresAt,
            sealed,
            digest,
            title,
            deck.grantId,
            deck.linkId,
            rules.day,
            rules.day,
            rules.perDay,
            rules.now,
          ),
        db
          .prepare(
            `UPDATE inbox SET id = ?, sent_at = ?, expires_at = ?, deck = ?, digest = ?, sealed_title = ?
             WHERE link_id = ? AND grant_id = ? AND id = ?
               AND EXISTS (SELECT 1 FROM grants WHERE id = ? AND link_id = ? AND ended_at IS NULL)
               AND EXISTS (SELECT 1 FROM links WHERE id = ? AND (deck_day IS NULL OR deck_day < ? OR (deck_day = ? AND decks_today < ?)))`,
          )
          .bind(
            deck.id,
            deck.sentAt,
            deck.expiresAt,
            sealed,
            digest,
            title,
            deck.linkId,
            deck.grantId,
            rules.replaces,
            deck.grantId,
            deck.linkId,
            deck.linkId,
            rules.day,
            rules.day,
            rules.perDay,
          ),
        db
          .prepare(
            `UPDATE links SET decks_today = CASE WHEN deck_day = ? THEN decks_today + 1 ELSE 1 END, deck_day = MAX(COALESCE(deck_day, ?), ?)
             WHERE id = ? AND EXISTS (SELECT 1 FROM inbox WHERE link_id = ? AND id = ?)`,
          )
          .bind(rules.day, rules.day, rules.day, deck.linkId, deck.linkId, deck.id),
      ]);
      return (inserted?.meta.changes ?? 0) + (replaced?.meta.changes ?? 0) === 1;
    },
    async listed(linkId, now) {
      const { results } = await db
        .prepare(`SELECT i.id, i.grant_id, i.sent_at, i.expires_at ${SERVED}`)
        .bind(linkId, now)
        .all<Row>();
      return results.map(entryFrom);
    },
    async served(id, linkId, now) {
      const row = await db
        .prepare(`SELECT i.id, i.grant_id, i.sent_at, i.expires_at, i.deck ${SERVED} AND i.id = ?`)
        .bind(linkId, now, id)
        .first<Row>();
      return row === null ? null : deckFrom(row, linkId);
    },
    async remove(id, linkId) {
      return (
        (await db.prepare("DELETE FROM inbox WHERE link_id = ? AND id = ?").bind(linkId, id).run()).meta.changes > 0
      );
    },
    async deleteExpired(now) {
      return (await db.prepare("DELETE FROM inbox WHERE expires_at <= ?").bind(now).run()).meta.changes;
    },
  };
}
