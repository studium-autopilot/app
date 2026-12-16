/**
 * The connector's store on D1 (`migrations/0001_connector.sql`). Every rule that must hold when two requests meet is one SQL
 * statement: a code is taken with `DELETE … RETURNING` (one caller gets it), a grant is inserted only while its link exists and
 * has fewer grants than its own `max_grants` or else `max`, a link only while fewer than `maxLinks` exist and a registered client
 * only while fewer than the day's cap registered (`d1Clients.ts`; `totals`, a one-row count kept beside the tables),
 * tokens are written only if the grant's version is still the one read. A request makes at most a handful of queries, far below
 * D1's 50.
 */
import type {
  AuthorizationCodeRecord,
  ClientInfo,
  ClientKind,
  ConnectorStore,
  FileKind,
  GrantRecord,
  GrantTokens,
  LinkRecord,
  PairingRecord,
} from "@studium-autopilot/connector";
import { fromBase64, toBase64 } from "./base64";
import { d1Approvals } from "./d1Approvals";
import { markUsed, UNUSED, wasUsed } from "./d1Challenges";
import { d1Clients } from "./d1Clients";
import { d1Files } from "./d1Files";
import { d1Janitor, ENDED_TOKENS } from "./d1Janitor";
import { countOnDay, dayBinds } from "./dayCount";
import { d1Inbox } from "./d1Inbox";
import { d1PlanInbox } from "./d1PlanInbox";
import { d1Text } from "./d1Text";
import type { R2BucketLike } from "./r2Text";

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  /** `size_after`: the database's size in bytes after the statement. */
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; meta?: { size_after?: number } }>;
  run(): Promise<{ meta: { changes: number } }>;
}

/** The part of Cloudflare's `D1Database` the store uses. */
export interface D1Database {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<{ meta: { changes: number } }[]>;
}

type Row = Record<string, unknown>;
const text = (value: unknown) => value as string;
const count = (value: unknown) => value as number;
const maybe = (value: unknown) => (value === null || value === undefined ? null : (value as number));

const linkFrom = (row: Row, prefix = ""): LinkRecord => ({
  id: text(row[`${prefix}id`]),
  credentialHash: text(row[`${prefix}credential_hash`]),
  createdAt: count(row[`${prefix}created_at`]),
  pairedAt: count(row[`${prefix}paired_at`]),
  codeDay: (row[`${prefix}code_day`] as string | null) ?? null,
  codesToday: count(row[`${prefix}codes_today`]),
  seenAt: count(row[`${prefix}seen_at`]),
  snapshot: typeof row[`${prefix}snapshot`] === "string" ? fromBase64(text(row[`${prefix}snapshot`])) : null,
  uploadedAt: maybe(row[`${prefix}uploaded_at`]),
  checkedAt: maybe(row[`${prefix}checked_at`]),
  uploadDay: (row[`${prefix}upload_day`] as string | null) ?? null,
  uploadsToday: count(row[`${prefix}uploads_today`]),
  lastUploadAt: maybe(row[`${prefix}last_upload_at`]),
  decks: row[`${prefix}decks`] === 1,
  plan: row[`${prefix}plan`] === 1 || row[`${prefix}plan`] === 2,
  // 2: the app also deletes the decks a change names (`DECK_DELETES_HEADER`); one column, so no migration. A Worker before it
  // reads 2 as no plan until the app's next call, which writes 1 back: a rollback loses only deletions, for a moment the plan.
  deletes: row[`${prefix}plan`] === 2,
  textAt: maybe(row[`${prefix}text_at`]),
  textBytes: maybe(row[`${prefix}text_bytes`]),
  textDay: (row[`${prefix}text_day`] as string | null | undefined) ?? null,
  textsToday: (row[`${prefix}texts_today`] as number | undefined) ?? 0,
  maxGrants: maybe(row[`${prefix}max_grants`]),
  fileKind: (row[`${prefix}file_kind`] as FileKind | null | undefined) ?? null,
  filePush: typeof row[`${prefix}file_push`] === "string" ? fromBase64(text(row[`${prefix}file_push`])) : null,
  fileAt: maybe(row[`${prefix}file_at`]),
  fileDay: (row[`${prefix}file_day`] as string | null | undefined) ?? null,
  filesToday: (row[`${prefix}files_today`] as number | undefined) ?? 0,
});

/**
 * `grants.expires_at` once held a cap of 90 days. Grants now end only when unused (`refresh_expires_at`); the column stays because
 * migrations only add (docs/connector.md › Deploying), and holds a time no clock reaches, so a version rolled back to keeps no cap.
 */
const NO_CAP = Number.MAX_SAFE_INTEGER;

const clientFrom = (row: Row): ClientInfo => ({ id: text(row.client_id), kind: text(row.client_kind) as ClientKind, host: text(row.client_host) });

const grantFrom = (row: Row): GrantRecord => ({
  id: text(row.id),
  linkId: text(row.link_id),
  client: clientFrom(row),
  resource: text(row.resource),
  scope: text(row.scope),
  createdAt: count(row.created_at),
  refreshExpiresAt: count(row.refresh_expires_at),
  refreshedAt: count(row.refreshed_at),
  acknowledgedAt: maybe(row.acknowledged_at),
  endedAt: maybe(row.ended_at),
  version: count(row.version),
  refreshDay: (row.refresh_day as string | null) ?? null,
  refreshesToday: count(row.refreshes_today),
  tokens: JSON.parse(text(row.tokens)) as GrantTokens,
});

/** The `plan` column: 0 none, 1 the app applies Lernplan changes, 2 those may also delete decks (`LinkRecord.deletes`). */
const planLevel = (plan: boolean, deletes: boolean): number => (plan ? (deletes ? 2 : 1) : 0);

const LINK_COLUMNS = ["id", "credential_hash", "created_at", "paired_at", "code_day", "codes_today", "seen_at", "snapshot", "uploaded_at", "checked_at", "upload_day", "uploads_today", "last_upload_at", "decks", "plan", "text_at", "text_bytes", "text_day", "texts_today", "max_grants", "file_kind", "file_push", "file_at", "file_day", "files_today"];


/**
 * `texts`: the R2 bucket of the text packs and the files' copies; without it the store keeps neither (docs/connector.md › Document
 * text, › Files).
 */
export function d1Store(db: D1Database, texts?: R2BucketLike): ConnectorStore {
  const one = (sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values).first<Row>();
  const run = async (sql: string, ...values: unknown[]) => (await db.prepare(sql).bind(...values).run()).meta.changes;
  const { staleLinks, deleteExpired, sweep } = d1Janitor(db);

  return {
    ...d1Clients(db),
    approvals: d1Approvals(db),
    inbox: d1Inbox(db),
    plans: d1PlanInbox(db),
    // The janitor asks for the links whose packs go first only where there are packs.
    ...(texts ? { text: d1Text(db, texts), staleLinks, files: d1Files(db, texts) } : {}),
    deleteExpired,
    sweep,
    async usage() {
      const { results, meta } = await db.prepare("SELECT links FROM totals").all<Row>();
      return { links: count(results[0]?.links ?? 0), bytes: typeof meta?.size_after === "number" ? meta.size_after : null };
    },
    // The day's count rides on the update that already keeps the link count: no row more. Its day only moves forward, as the
    // registrations' does.
    // A link through `open` also counts, and stops at, its own day's cap on the same row (`openPerDay`; 0 for any other link). An
    // attested one's challenge is marked used (`d1Challenges.ts`). The count needs the link and no mark: the mark goes in after it,
    // so of requests racing with one body only the one whose link went in counts, the others' batches finding the mark it wrote.
    async createLink({ id, credentialHash, now, decks, plan, deletes, challengeUntil }, caps) {
      const open = caps.openPerDay === undefined ? 0 : 1;
      const [inserted] = await db.batch([
        db
          .prepare(
            `INSERT INTO links (id, credential_hash, created_at, paired_at, seen_at, decks, plan) SELECT ?, ?, ?, ?, ?, ?, ? FROM totals
             WHERE links < ? AND (CASE WHEN link_day >= ? THEN links_today ELSE 0 END) < ?
               AND (? = 0 OR (CASE WHEN open_link_day >= ? THEN open_links_today ELSE 0 END) < ?) AND ${UNUSED}`,
          )
          .bind(id, credentialHash, now, now, now, decks ? 1 : 0, planLevel(plan ?? false, deletes ?? false), caps.max, caps.day, caps.perDay, open, caps.day, caps.openPerDay ?? 0, id),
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
      return count(totals?.link_day) >= caps.day && count(totals?.links_today) >= caps.perDay ? "today" : open ? "open_today" : "today";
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
        toBase64(sealed), now, now, now, now, ...dayBinds(limits.day), linkId, now - limits.every, limits.day, limits.perDay,
      );
      return changed === 1;
    },
    async checked(linkId, now, every) {
      await run("UPDATE links SET checked_at = ?, seen_at = ? WHERE id = ? AND (checked_at IS NULL OR checked_at <= ?)", now, now, linkId, now - every);
    },
    async announceDecks(linkId, on) {
      await run("UPDATE links SET decks = ? WHERE id = ? AND decks != ?", on ? 1 : 0, linkId, on ? 1 : 0);
    },
    async announcePlan(linkId, on, deletes) {
      const level = planLevel(on, deletes);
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
          .prepare("DELETE FROM pending WHERE link_id = ? AND key <> ? AND (kind = 'pairing' OR expires_at <= ?) AND EXISTS (SELECT 1 FROM pending WHERE key = ?)")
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
      const row = await one("SELECT link_id, wrapped, expires_at FROM pending WHERE key = ? AND kind = 'pairing' AND expires_at > ?", lookup, now);
      return row ? pairingFrom(row) : null;
    },
    async takePairing(lookup, now) {
      const row = await one("DELETE FROM pending WHERE key = ? AND kind = 'pairing' AND expires_at > ? RETURNING link_id, wrapped, expires_at", lookup, now);
      return row ? pairingFrom(row) : null;
    },

    async putAuthorizationCode(key, code) {
      const { linkId, key: wrapped, expiresAt, ...data } = code;
      const changed = await run(
        "INSERT INTO pending (key, kind, link_id, expires_at, data, wrapped) SELECT ?, 'authorization', id, ?, ?, ? FROM links WHERE id = ?",
        key, expiresAt, JSON.stringify(data), wrapped, linkId,
      );
      return changed === 1;
    },
    async takeAuthorizationCode(key) {
      const row = await one("DELETE FROM pending WHERE key = ? AND kind = 'authorization' RETURNING link_id, expires_at, data, wrapped", key);
      if (!row) return null;
      return { ...(JSON.parse(text(row.data)) as object), linkId: text(row.link_id), key: text(row.wrapped), expiresAt: count(row.expires_at) } as AuthorizationCodeRecord;
    },

    // A link that is gone has no grants and the default places: the pairing code it left can't be taken either.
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
        grant.id, grant.linkId, grant.client.id, grant.client.kind, grant.client.host, grant.resource, grant.scope, grant.createdAt, NO_CAP,
        grant.refreshExpiresAt, grant.refreshedAt, JSON.stringify(grant.tokens), grant.linkId, max, grant.linkId,
      );
      return changed === 1;
    },
    async grant(id) {
      const row = await one("SELECT * FROM grants WHERE id = ?", id);
      return row ? grantFrom(row) : null;
    },
    async grantWithLink(id) {
      const linkColumns = LINK_COLUMNS.map((column) => `l.${column} AS l_${column}`).join(", ");
      const row = await one(`SELECT g.*, ${linkColumns} FROM grants g JOIN links l ON l.id = g.link_id WHERE g.id = ?`, id);
      return row ? { grant: grantFrom(row), link: linkFrom(row, "l_") } : null;
    },
    async updateTokens(grant, tokens, refreshExpiresAt, now, day) {
      const changed = await run(
        `UPDATE grants SET tokens = ?, refresh_expires_at = ?, refreshed_at = ?, version = version + 1, ${countOnDay("refreshes_today", "refresh_day")}
         WHERE id = ? AND version = ?`,
        JSON.stringify(tokens), refreshExpiresAt, now, ...dayBinds(day), grant.id, grant.version,
      );
      return changed === 1;
    },
    async deleteGrant(id, linkId) {
      return (await run("DELETE FROM grants WHERE id = ? AND link_id = ?", id, linkId)) > 0;
    },
    async endGrant(id, now) {
      await db.batch([
        db.prepare("DELETE FROM grants WHERE id = ? AND acknowledged_at IS NOT NULL").bind(id),
        db.prepare("UPDATE grants SET tokens = ?, ended_at = ?, version = version + 1 WHERE id = ? AND acknowledged_at IS NULL AND ended_at IS NULL").bind(ENDED_TOKENS, now, id),
      ]);
    },
    async grantsOf(linkId) {
      const { results } = await db.prepare("SELECT * FROM grants WHERE link_id = ? ORDER BY created_at").bind(linkId).all<Row>();
      return results.map(grantFrom);
    },
    // A tombstone the app showed goes; a live grant is marked once, and a repeat finds it and writes nothing.
    async acknowledge(grantId, linkId, now) {
      const [ended, seen] = await db.batch([
        db.prepare("DELETE FROM grants WHERE id = ? AND link_id = ? AND ended_at IS NOT NULL").bind(grantId, linkId),
        db.prepare("UPDATE grants SET acknowledged_at = ? WHERE id = ? AND link_id = ? AND acknowledged_at IS NULL").bind(now, grantId, linkId),
      ]);
      if ((ended?.meta.changes ?? 0) + (seen?.meta.changes ?? 0) > 0) return true;
      return (await one("SELECT 1 AS found FROM grants WHERE id = ? AND link_id = ?", grantId, linkId)) !== null;
    },

  };
}

const pairingFrom = (row: Row): PairingRecord => ({ linkId: text(row.link_id), key: text(row.wrapped), expiresAt: count(row.expires_at) });
