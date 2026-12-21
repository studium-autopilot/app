/**
 * The app's answers to sign-ins it approves (`migrations/0011_approvals.sql`). Each rule that must hold when requests meet is a
 * statement: a request is answered once (the insert only where its key isn't, by whichever link comes first), within the link's
 * pairing codes of the day (counted on the link's row as a code is), one answer per link (the link's earlier one goes once this
 * one is in), the count and the replacement only for the row this call wrote (its nonce; a repeated answer writes nothing), and a
 * yes is taken once (an update that matches its wrapped K, which is unique per answer).
 */
import type { ApprovalRecord, ApprovalStore } from "@studium-autopilot/connector";
import type { D1Database } from "./d1Store";
import { countOnDay, dayBinds } from "./dayCount";

type Row = Record<string, unknown>;

const recordFrom = (row: Row): ApprovalRecord => ({
  linkId: row.link_id as string,
  answer: row.answer as ApprovalRecord["answer"],
  key: (row.wrapped as string | null) ?? null,
  expiresAt: row.expires_at as number,
});

/** The statements' condition that this call's insert went in: its row with its nonce, which a repeat of the answer doesn't have. */
const OWN = "EXISTS (SELECT 1 FROM approvals WHERE key = ? AND nonce = ?)";

export function d1Approvals(db: D1Database): ApprovalStore {
  return {
    async get(lookup, now) {
      const row = await db
        .prepare("SELECT link_id, answer, wrapped, expires_at FROM approvals WHERE key = ? AND expires_at > ?")
        .bind(lookup, now)
        .first<Row>();
      return row ? recordFrom(row) : null;
    },
    async put(lookup, record, now, limits) {
      const [inserted] = await db.batch([
        db
          .prepare(
            `INSERT INTO approvals (key, link_id, expires_at, answer, wrapped, nonce) SELECT ?, id, ?, ?, ?, ? FROM links
             WHERE id = ? AND (code_day IS NOT ? OR codes_today < ?) AND NOT EXISTS (SELECT 1 FROM approvals WHERE key = ?)`,
          )
          .bind(
            lookup,
            record.expiresAt,
            record.answer,
            record.key,
            record.nonce,
            record.linkId,
            limits.day,
            limits.perDay,
            lookup,
          ),
        db
          .prepare(`DELETE FROM approvals WHERE link_id = ? AND key <> ? AND ${OWN}`)
          .bind(record.linkId, lookup, lookup, record.nonce),
        db
          .prepare(`UPDATE links SET ${countOnDay("codes_today", "code_day")} WHERE id = ? AND ${OWN}`)
          .bind(...dayBinds(limits.day), record.linkId, lookup, record.nonce),
      ]);
      if (inserted?.meta.changes === 1) return "stored";
      const state = await db
        .prepare(
          "SELECT (SELECT COUNT(*) FROM links WHERE id = ?) AS link, (SELECT COUNT(*) FROM approvals WHERE key = ? AND expires_at > ?) AS answered",
        )
        .bind(record.linkId, lookup, now)
        .first<Row>();
      if (!state?.link) return "gone";
      return state.answered ? "answered" : "limited";
    },
    async take(lookup, key, now) {
      const changed = await db
        .prepare(
          "UPDATE approvals SET answer = 'used', wrapped = NULL WHERE key = ? AND answer = 'yes' AND wrapped = ? AND expires_at > ?",
        )
        .bind(lookup, key, now)
        .run();
      return changed.meta.changes === 1;
    },
  };
}

/** The janitor's statement: answers whose request ran out by `now`. */
export const expiredApprovals = (db: D1Database, now: number) =>
  db.prepare("DELETE FROM approvals WHERE expires_at <= ?").bind(now);
