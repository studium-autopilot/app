/**
 * D1 storage through `/register` (security re-review 17.11.2026, finding 2). A registration stored up to 8 KB in 2 rows, also
 * while new links got 503, and nothing capped the table: one day's writes (50,000 registrations) added 412 MB, kept for a day. And
 * one link at its caps took 135 KB, so 3,000 links needed 406 MB, not the 320 MB the docs said. Now a registration holds at most 2
 * redirect URIs of 1 KB together, none is taken past the size check that stops new links, and the hourly janitor deletes one
 * without a grant an hour after it was made. The link at its caps is measured here, with a deck an AI client sent at the inbox's
 * sealed cap; docs/connector.md › Limits does the sums.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { MAX_DECK_TITLE, MAX_PLAN_ENTRIES, MAX_SEALED_DECK_BYTES, MAX_SEALED_PLAN_BYTES } from "@studium-autopilot/connector/client";
import { d1Inbox } from "./d1Inbox";
import { d1PlanInbox } from "./d1PlanInbox";
import { d1Store, type D1Database, type D1Statement } from "./d1Store";
import { metered } from "./testingAttacks";
import {
  appCall,
  authorizeQuery,
  connect,
  json,
  linkDevice,
  newCode,
  openConsent,
  pkce,
  redirectParams,
  request,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  type TestServer,
} from "./testing";
import { answerApproval, openSignIn, tokenOf } from "./testingApproval";

/** Decimal, as `FULL_BYTES` reads D1's 500 MB. */
const MB = 1_000_000;
const HOUR_MS = 3_600_000;
/** Registered clients stop at 10,000 at once, each 1,406 bytes (300 took 421,888, "the size after the janitor" below). */
const REGISTRATIONS_BYTES = 10_000 * 1_406;
const sizeOf = async (db: D1Database) => ((await db.prepare("SELECT 1").all()) as { meta?: { size_after?: number } }).meta?.size_after ?? 0;
/** The most a registration may hold: 2 redirect URIs of 1 KB together, as JSON. */
const largest = (tag: string) => [`https://${tag}.example/${"x".repeat(497 - tag.length)}`, `http://127.0.0.1/${"y".repeat(486)}`];
const register = (server: TestServer, address: string, uris: string[]) =>
  server.connector.fetch(request({ method: "POST", path: "/register", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: uris }), address }));

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

describe("what a registration may hold", () => {
  it("at most 2 redirect URIs of 1 KB together; the re-review's four of 2 KB are refused", async () => {
    const server = testServer(db);
    expect(JSON.stringify(largest("a")).length).toBe(1_024);
    const fat = Array.from({ length: 4 }, (_, i) => `https://a${i}.example/${"x".repeat(1_970)}`);
    for (const uris of [fat, [...largest("a"), "http://127.0.0.1/cb"], [largest("a")[0] as string, `${largest("a")[1] as string}z`]]) {
      const refused = await register(server, "192.0.2.10", uris);
      expect([refused.status, json(refused).error]).toEqual([400, "invalid_redirect_uri"]);
    }
    const accepted = await register(server, "192.0.2.10", largest("a"));
    expect(accepted.status).toBe(201);
    const stored = await db.prepare("SELECT length(redirect_uris) AS n FROM clients WHERE id = ?").bind(json(accepted).client_id).first<{ n: number }>();
    expect(stored?.n).toBe(1_024);
  });
});

describe("/register when the connector is full", () => {
  it("past the size check that stops new links (400 MB) it answers 503 and stores nothing", async () => {
    type Sized = D1Statement & { raw: D1Statement };
    const sized = (inner: D1Statement): Sized => ({
      raw: inner,
      bind: (...values) => sized(inner.bind(...values)),
      first: (() => inner.first()) as D1Statement["first"],
      all: (async () => ({ ...(await inner.all()), meta: { size_after: 400 * MB } })) as D1Statement["all"],
      run: () => inner.run(),
    });
    const full: D1Database = { prepare: (sql) => sized(db.prepare(sql)), batch: (statements) => db.batch(statements.map((one) => (one as Sized).raw)) };
    const alerts: unknown[] = [];
    const server = testServer(db, undefined, { store: d1Store(full), alert: (line) => alerts.push(line) });
    const before = await db.prepare("SELECT COUNT(*) AS n FROM clients").first();
    const statuses: number[] = [];
    for (let i = 0; i < 300; i++) statuses.push((await register(server, `2001:db8:${(i + 1).toString(16)}::1`, largest("b"))).status);
    expect(statuses.every((status) => status === 503)).toBe(true);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM clients").first()).toEqual(before);
    expect(alerts[0]).toEqual({ alert: "connector_full", links: expect.any(Number), bytes: 400 * MB });
  });

  it("at 3,000 links but below the size check it still registers: a linked student may add a client", async () => {
    const own = await testDatabase();
    try {
      const server = testServer(own.db);
      await own.db.prepare("UPDATE totals SET links = 3000").run();
      expect((await register(server, "192.0.2.11", ["http://127.0.0.1/cb"])).status).toBe(201);
    } finally {
      await own.dispose();
    }
  });
});

describe("the hourly janitor and registrations", () => {
  it("deletes one without a grant an hour after it was made; a younger one, one in a sign-in and one with a grant stay", async () => {
    const own = await testDatabase();
    try {
      const server = testServer(own.db);
      const idOf = async (address: string, uris = ["http://127.0.0.1/cb"]) => json(await register(server, address, uris)).client_id as string;
      const unused = await idOf("192.0.2.20");
      const used = await idOf("192.0.2.21");
      const link = await linkDevice(server);
      await connect(server, link.code, pkce(used, "http://127.0.0.1:5000/cb"));
      server.advance(50 * 60_000);
      const signingIn = await idOf("192.0.2.22");
      server.advance(5 * 60_000);
      const pairing = pkce(signingIn, "http://127.0.0.1:5001/cb");
      const { session } = await openConsent(server, authorizeQuery(pairing));
      server.advance(6 * 60_000);
      const counts = await server.connector.sweepExpired();
      expect(counts.clients).toBe(1);
      const left = await own.db.prepare("SELECT id FROM clients ORDER BY id").all<{ id: string }>();
      expect(left.results.map((row) => row.id)).not.toContain(unused);
      expect(left.results.map((row) => row.id).sort()).toEqual([used, signingIn].sort());
      const code = redirectParams(await submitCode(server, session as string, await newCode(server, link))).code as string;
      const exchanged = await tokenCall(server, { grant_type: "authorization_code", code, client_id: signingIn, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier });
      expect(exchanged.status).toBe(200);
    } finally {
      await own.dispose();
    }
  });

  it("pays one row per registration deleted (the re-review's 300)", async () => {
    const own = await testDatabase();
    try {
      const m = metered(own.db);
      const server = testServer(m.db);
      for (let i = 0; i < 300; i++) expect((await register(server, `2001:db8:${(i + 1).toString(16)}::1`, largest("c"))).status).toBe(201);
      server.advance(HOUR_MS);
      const before = m.totals.written;
      expect(await server.connector.sweepExpired()).toEqual({ pending: 0, clients: 300 });
      expect((m.totals.written - before) / 300).toBeLessThan(1.1);
    } finally {
      await own.dispose();
    }
  }, 120_000);

  it("deletes only codes that ran out: a live pairing code stays (the re-review's H)", async () => {
    const own = await testDatabase();
    try {
      const server = testServer(own.db);
      const expired = await linkDevice(server);
      server.advance(10 * 60_000);
      const live = await linkDevice(server);
      expect(await server.connector.sweepExpired()).toEqual({ pending: 1, clients: 0 });
      const left = await own.db.prepare("SELECT link_id FROM pending").all<{ link_id: string }>();
      expect(left.results.map((row) => row.link_id)).toEqual([live.id]);
      expect(left.results.map((row) => row.link_id)).not.toContain(expired.id);
    } finally {
      await own.dispose();
    }
  });
});

describe("one link at its caps", () => {
  /**
   * A 64 KB snapshot, three grants through three registered clients that each hold the most a registration may, every grant with
   * its full token history (100 refresh hashes, the most access and refresh slots), the authorization code a sign-in leaves, the
   * one approval a link holds (answered yes and not yet taken, K wrapped in it), and the one deck an AI client may queue, at the
   * inbox's sealed cap.
   */
  it("takes so little that 3,000 of them, the registrations at their cap and the schema stay below the 400 MB check", async () => {
    const own = await testDatabase();
    try {
      const server = testServer(own.db);
      const before = await sizeOf(own.db);
      const link = await linkDevice(server);
      const junk = new Uint8Array(randomBytes(65_536));
      junk[0] = 1;
      expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: junk })).status).toBe(200);
      // The link's one approval, at its largest: answered yes, its K wrapped until a browser takes it or the janitor deletes it.
      expect((await answerApproval(server, link, await tokenOf(server, await openSignIn(server)), "yes")).status).toBe(204);
      const refreshTokens: { token: string; previous: string; client: string }[] = [];
      for (let g = 0; g < 3; g++) {
        // The fattest registration the server takes: the re-review's four URIs of 2 KB, else the most it allows now.
        let uris = Array.from({ length: 4 }, (_, i) => `https://g${g}${i}.example/${"x".repeat(1_960)}`);
        let registered = await register(server, `2001:db8:ff${g}::1`, uris);
        if (registered.status !== 201) [uris, registered] = [largest(`g${g}`), await register(server, `2001:db8:ff${g}::2`, largest(`g${g}`))];
        const client = json(registered).client_id as string;
        if (g === 2) {
          // A sign-in left unexchanged: its authorization code stays until the next code or the hourly janitor.
          const { session } = await openConsent(server, authorizeQuery(pkce(client, uris[0])));
          expect((await submitCode(server, session as string, await newCode(server, link))).status).toBe(302);
        }
        const tokens = await connect(server, g === 0 ? link.code : await newCode(server, link), pkce(client, uris[0]));
        refreshTokens.push({ token: tokens.refresh_token, previous: "", client });
      }
      const refresh = async (one: (typeof refreshTokens)[number], token: string) => {
        const response = await tokenCall(server, { grant_type: "refresh_token", refresh_token: token, client_id: one.client });
        expect(response.status).toBe(200);
        return json(response).refresh_token as string;
      };
      // 102 refreshes each, over two days (100 a day): the history keeps the last 100 hashes. Two replays fill the slots.
      for (const day of [100, 2]) {
        for (const one of refreshTokens) {
          for (let r = 0; r < day; r++) [one.previous, one.token] = [one.token, await refresh(one, one.token)];
        }
        server.advance(86_400_000);
      }
      for (const one of refreshTokens) for (let r = 0; r < 2; r++) await refresh(one, one.previous);
      const rows = await own.db
        .prepare("SELECT (SELECT COUNT(*) FROM grants) AS grants, (SELECT COUNT(*) FROM pending WHERE kind = 'authorization') AS codes, (SELECT COUNT(*) FROM approvals WHERE wrapped IS NOT NULL) AS approvals")
        .first();
      expect(rows).toEqual({ grants: 3, codes: 1, approvals: 1 });
      const linkOnly = (await sizeOf(own.db)) - before;
      // The deck the inbox may hold for this link: as many bytes as the sealed cap allows, sent by one of its grants, its day counted.
      const inbox = d1Inbox(own.db);
      const now = server.now();
      const deckOf = (linkId: string, grantId: string) => ({
        id: randomBytes(16).toString("base64url"),
        linkId,
        grantId,
        sentAt: now,
        expiresAt: now + 14 * 86_400_000,
        sealed: new Uint8Array(randomBytes(MAX_SEALED_DECK_BYTES)),
        // The digest and the longest title sealed: 60 characters of 4 bytes, the version byte, IV and tag.
        digest: new Uint8Array(randomBytes(32)),
        title: new Uint8Array(randomBytes(1 + 12 + 4 * MAX_DECK_TITLE + 16)),
      });
      const rules = { replaces: null, now, day: "2026-11-18", perDay: 20 };
      const grant = ((await own.db.prepare("SELECT id FROM grants WHERE link_id = ? LIMIT 1").bind(link.id).first()) as { id: string }).id;
      expect(await inbox.put(deckOf(link.id, grant), rules)).toBe(true);
      const withOne = (await sizeOf(own.db)) - before;
      // The first deck fills the inbox's empty root page; many take more each (a page of the row and two of overflow, and the
      // index), so a deck's share is measured over 100 more, each of a link and grant of its own.
      for (let i = 0; i < 100; i++) {
        await own.db.prepare("INSERT INTO links (id, credential_hash, created_at, paired_at, seen_at) VALUES (?, 'h', 0, 0, 0)").bind(`bulk-link-${i}`).run();
        await own.db
          .prepare("INSERT INTO grants (id, link_id, client_id, client_kind, client_host, resource, scope, created_at, expires_at, refresh_expires_at, refreshed_at, tokens) VALUES (?, ?, 'c', 'web', 'h', 'r', 'read', 0, ?, ?, 0, '{}')")
          .bind(`bulk-grant-${i}`, `bulk-link-${i}`, now + 86_400_000, now + 86_400_000)
          .run();
      }
      const beforeDecks = await sizeOf(own.db);
      for (let i = 0; i < 100; i++) expect(await inbox.put(deckOf(`bulk-link-${i}`, `bulk-grant-${i}`), rules)).toBe(true);
      const perDeck = ((await sizeOf(own.db)) - beforeDecks) / 100;
      const perPlan = await planInboxShare(now);
      const total = linkOnly + perDeck + perPlan.bytes;
      const sum = 3_000 * total + REGISTRATIONS_BYTES + before;
      console.log(
        `one link at its caps: ${linkOnly} bytes; a deck at the sealed cap (${MAX_SEALED_DECK_BYTES} bytes) ${withOne - linkOnly} for the first, ${perDeck} each of 100 more; ` +
          `the plan inbox at its caps (${MAX_SEALED_PLAN_BYTES} sealed bytes) ${perPlan.bytes} after ${CHURN_ROUNDS} rounds of churn at the worst split, ${perPlan.split} (${perPlan.all}) → ` +
          `3,000 links with a deck and plan changes: ${((3_000 * total) / MB).toFixed(1)} MB (the decks ${((3_000 * perDeck) / MB).toFixed(1)} MB, the plan changes ` +
          `${((3_000 * perPlan.bytes) / MB).toFixed(1)} MB), + registrations ${(REGISTRATIONS_BYTES / MB).toFixed(1)} MB + schema ${(before / MB).toFixed(2)} MB = ` +
          `${(sum / MB).toFixed(1)} MB (the check: 400 MB, D1 Free: 500 MB)`,
      );
      // The plan inbox's budget (U4 spec §3): its caps keep 3 MB below the check, else they go down.
      expect(sum).toBeLessThanOrEqual(397 * MB);
    } finally {
      await own.dispose();
    }
  }, 300_000);
});

/** Rounds of the app applying a link's oldest change and an assistant writing a new one, per link. */
const CHURN_ROUNDS = 15;

/**
 * A link's share of the plan inbox at its caps: the sealed bytes split as each number of changes up to five may hold them, each
 * split over 100 links of their own in a database of its own, and the worst kept. Measured packed (every link's changes written
 * at once, through `put`) and after churn: `CHURN_ROUNDS` rounds in which, for every link in a random order, the app applies the
 * oldest change and an assistant writes one of the same size, as links take turns in real use. A round is one batch of the rows
 * `remove` deletes and `put` inserts (a store call each would take minutes here). Churn leaves pages part empty (a deleted row's
 * room is reused only by a row that fits it), so only the churned figure counts. How rows fill pages depends on their size, so no
 * one split is the worst by reasoning alone.
 */
async function planInboxShare(now: number): Promise<{ bytes: number; split: string; all: string }> {
  const rules = { now, day: "2026-11-18", perDay: 50, maxEntries: MAX_PLAN_ENTRIES, maxBytes: MAX_SEALED_PLAN_BYTES };
  let seed = 4242;
  const random = () => ((seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0), seed >>> 8);
  const shares: { packed: number; churned: number; split: string }[] = [];
  for (let count = 1; count <= MAX_PLAN_ENTRIES; count++) {
    const sizes = Array.from({ length: count }, (_, i) => Math.floor(MAX_SEALED_PLAN_BYTES / count) + (i < MAX_SEALED_PLAN_BYTES % count ? 1 : 0));
    const own = await testDatabase();
    try {
      const plans = d1PlanInbox(own.db);
      const links = Array.from({ length: 100 }, (_, i) => ({ link: `plan-link-${i}`, grant: `plan-grant-${i}`, waiting: [] as { id: string; size: number }[] }));
      for (const { link, grant } of links) {
        await own.db.prepare("INSERT INTO links (id, credential_hash, created_at, paired_at, seen_at) VALUES (?, 'h', 0, 0, 0)").bind(link).run();
        await own.db
          .prepare("INSERT INTO grants (id, link_id, client_id, client_kind, client_host, resource, scope, created_at, expires_at, refresh_expires_at, refreshed_at, tokens) VALUES (?, ?, 'c', 'web', 'h', 'r', 'read', 0, ?, ?, 0, '{}')")
          .bind(grant, link, now + 86_400_000, now + 86_400_000)
          .run();
      }
      const changeOf = (one: (typeof links)[number], size: number) => {
        const id = randomBytes(16).toString("base64url");
        one.waiting.push({ id, size });
        return { id, linkId: one.link, grantId: one.grant, sentAt: now, expiresAt: now + 7 * 86_400_000, sealed: new Uint8Array(randomBytes(size)) };
      };
      const before = await sizeOf(own.db);
      for (const one of links) for (const size of sizes) expect(await plans.put(changeOf(one, size), rules)).toBe(true);
      const packed = ((await sizeOf(own.db)) - before) / 100;
      for (let round = 0; round < CHURN_ROUNDS; round++) {
        const order = [...links];
        for (let i = order.length - 1; i > 0; i--) {
          const j = random() % (i + 1);
          [order[i], order[j]] = [order[j]!, order[i]!];
        }
        const statements = order.flatMap((one) => {
          const oldest = one.waiting.shift()!;
          const change = changeOf(one, oldest.size);
          return [
            own.db.prepare("DELETE FROM plan_inbox WHERE link_id = ? AND id = ?").bind(one.link, oldest.id),
            own.db
              .prepare("INSERT INTO plan_inbox (link_id, id, grant_id, sent_at, expires_at, change, sealed_bytes) VALUES (?, ?, ?, ?, ?, ?, ?)")
              .bind(change.linkId, change.id, change.grantId, change.sentAt, change.expiresAt, Buffer.from(change.sealed).toString("base64"), change.sealed.length),
          ];
        });
        const results = await own.db.batch(statements);
        expect(results.every((result) => result.meta.changes === 1)).toBe(true);
      }
      shares.push({ packed, churned: ((await sizeOf(own.db)) - before) / 100, split: sizes.join(" + ") });
    } finally {
      await own.dispose();
    }
  }
  const worst = shares.reduce((most, one) => (one.churned > most.churned ? one : most));
  return { bytes: worst.churned, split: worst.split, all: shares.map((one) => `${one.split}: ${one.packed} packed, ${one.churned} churned`).join("; ") };
}

describe("the size after the janitor (the re-review's D2)", () => {
  it("on Miniflare the size falls back once the rows are deleted; on D1 that is a phase 3 check", async () => {
    const own = await testDatabase();
    try {
      const server = testServer(own.db);
      const empty = await sizeOf(own.db);
      for (let i = 0; i < 300; i++) await register(server, `2001:db8:${(i + 1).toString(16)}::1`, largest("d"));
      const full = await sizeOf(own.db);
      server.advance(HOUR_MS);
      await server.connector.sweepExpired();
      const swept = await sizeOf(own.db);
      console.log(`size_after: empty ${empty}, after 300 registrations ${full}, after the janitor ${swept}`);
      expect(full).toBeGreaterThan(empty);
      expect(swept).toBeLessThan(full);
    } finally {
      await own.dispose();
    }
  }, 120_000);
});
