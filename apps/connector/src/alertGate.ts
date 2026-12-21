/**
 * Which alert mail may go out now (`migrations/0002_alert_mail.sql`): one row per kind, claimed by one statement, so of any number
 * of isolates and requests at once one mails. A claim holds the kind for an hour (a send that failed, or an isolate that died
 * while sending, is tried again then); a mail that went out holds it until the next 00:00 UTC, D1's day, when the caps that
 * alert reset too. A kind that only moves forward: a claim never sets `next_at` back.
 *
 * One mail's kinds are claimed in one statement and recorded in one, however many there are: a cron's invocation shares Workers
 * Free's 50 D1 queries with the connector's janitor and the sync relay's (docs/relay.md › A cron's D1 queries), so the gate costs two.
 */
import type { D1Database } from "./d1Store";

export const LEASE_MS = 60 * 60_000;
const DAY_MS = 86_400_000;

/** 00:00 UTC after `now`. */
export const nextUtcDay = (now: number) => (Math.floor(now / DAY_MS) + 1) * DAY_MS;

export interface AlertGate {
  /** Which of `kinds` this caller may mail now; holds each for `LEASE_MS`. One D1 query. Throws when D1 refuses. */
  claim(kinds: readonly string[], now: number): Promise<Set<string>>;
  /** These mails went out: no other of each kind until its `until`. One D1 query. */
  sent(held: readonly { kind: string; until: number }[]): Promise<void>;
}

// `WHERE true`: SQLite's upsert after a SELECT needs a WHERE, or it reads ON CONFLICT as a join's ON.
const CLAIM = `INSERT INTO alert_mail (kind, next_at) SELECT value, ?1 FROM json_each(?2) WHERE true
  ON CONFLICT (kind) DO UPDATE SET next_at = excluded.next_at WHERE alert_mail.next_at <= ?3
  RETURNING kind`;
const SENT = `UPDATE alert_mail SET next_at = MAX(next_at, (SELECT json_extract(j.value, '$[1]') FROM json_each(?1) j WHERE json_extract(j.value, '$[0]') = alert_mail.kind))
  WHERE kind IN (SELECT json_extract(value, '$[0]') FROM json_each(?1))`;

export function d1AlertGate(db: D1Database): AlertGate {
  return {
    async claim(kinds, now) {
      if (kinds.length === 0) return new Set();
      const { results } = await db
        .prepare(CLAIM)
        .bind(now + LEASE_MS, JSON.stringify(kinds), now)
        .all<{ kind: string }>();
      return new Set(results.map((row) => row.kind));
    },
    async sent(held) {
      if (held.length === 0) return;
      await db
        .prepare(SENT)
        .bind(JSON.stringify(held.map(({ kind, until }) => [kind, until])))
        .run();
    },
  };
}
