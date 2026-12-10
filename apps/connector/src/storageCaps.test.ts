/**
 * Filling D1 (security review 17.11.2026, finding 1): anyone may link a "device" and upload bytes the server can't tell from a
 * sealed snapshot. Uncapped, about 1,500 links of 256 KB filled D1 Free's 500 MB, one grant and a monthly heartbeat each kept them
 * past the janitor, and then inserts failed for every student. Now a snapshot is at most 64 KB, new links stop at 3,000 links or
 * 400 MB with a line an alert watches, and the per-address limits count an IPv6 /64 as one client.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { IPV6, metered } from "./testingAttacks";
import { d1Store, type D1Database, type D1Statement } from "./d1Store";
import { appCall, base64url, connect, INVITE, linkDevice, request, testDatabase, testServer, upload, type TestServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

const sealedLooking = (bytes: number) => {
  const blob = new Uint8Array(randomBytes(bytes));
  blob[0] = 1;
  return blob;
};

const newLink = (target: TestServer, address = "192.0.2.1") =>
  target.connector.fetch(
    request({ method: "POST", path: "/v1/link", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite: INVITE, key: base64url(randomBytes(32)), upload_secret: base64url(randomBytes(32)) }), address }),
  );

describe("a sealed snapshot's size", () => {
  it("is at most 64 KB: 256 KB of random bytes is refused before anything is stored", async () => {
    const link = await linkDevice(server);
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealedLooking(262_144) })).status).toBe(413);
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealedLooking(65_537) })).status).toBe(413);
    expect(await db.prepare("SELECT snapshot FROM links WHERE id = ?").bind(link.id).first()).toEqual({ snapshot: null });
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealedLooking(65_536) })).status).toBe(200);
  });

  it("leaves the demo student far below the cap", async () => {
    const link = await linkDevice(server);
    expect((await upload(server, link)).status).toBe(200);
    const stored = await db.prepare("SELECT length(snapshot) AS n FROM links WHERE id = ?").bind(link.id).first<{ n: number }>();
    expect(((stored?.n ?? 0) * 3) / 4).toBeLessThan(16_384);
  });
});

describe("new links stop when the connector is full", () => {
  it("past 3,000 links: 503 connector_full, and a line an alert watches", async () => {
    const own = await testDatabase();
    try {
      const alerts: unknown[] = [];
      const full = testServer(own.db, undefined, { alert: (line) => alerts.push(line) });
      const now = full.now();
      await own.db
        .prepare(
          "INSERT INTO links (id, credential_hash, created_at, paired_at, seen_at) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 3000) SELECT 'fill-' || i, 'x', ?, ?, ? FROM n",
        )
        .bind(now, now, now)
        .run();
      await full.connector.sweep();
      const refused = await newLink(full);
      expect([refused.status, JSON.parse(refused.body).error, refused.headers["retry-after"]]).toEqual([503, "connector_full", "86400"]);
      expect(alerts).toEqual([{ alert: "connector_full", links: 3_000, bytes: expect.any(Number) }]);
      expect(await own.db.prepare("SELECT COUNT(*) AS n FROM links").first()).toEqual({ n: 3_000 });
      await own.db.prepare("DELETE FROM links WHERE id = 'fill-1'").run();
      await full.connector.sweep();
      expect((await newLink(full)).status).toBe(201);
    } finally {
      await own.dispose();
    }
  });

  it("at 400 MB of database, whatever the count", async () => {
    type Sized = D1Statement & { raw: D1Statement };
    const sized = (inner: D1Statement): Sized => ({
      raw: inner,
      bind: (...values) => sized(inner.bind(...values)),
      first: (() => inner.first()) as D1Statement["first"],
      all: (async () => ({ ...(await inner.all()), meta: { size_after: 400 * 1024 * 1024 } })) as D1Statement["all"],
      run: () => inner.run(),
    });
    const reportsFull: D1Database = { prepare: (sql) => sized(db.prepare(sql)), batch: (statements) => db.batch(statements.map((one) => (one as Sized).raw)) };
    const alerts: unknown[] = [];
    const full = testServer(db, undefined, { store: d1Store(reportsFull), alert: (line) => alerts.push(line) });
    expect((await newLink(full)).status).toBe(503);
    expect(alerts).toEqual([{ alert: "connector_full", links: expect.any(Number), bytes: 400 * 1024 * 1024 }]);
  });

  it("the app's existing link keeps uploading while new links are refused", async () => {
    const link = await linkDevice(server);
    await db.prepare("UPDATE totals SET links = 3000").run();
    expect((await newLink(server)).status).toBe(503);
    expect((await upload(server, link)).status).toBe(200);
    await server.connector.sweep();
  });
});

describe("per-address limits", () => {
  const register = (address: string) =>
    server.connector.fetch(request({ method: "POST", path: "/register", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://127.0.0.1/cb"] }), address }));

  it("count an IPv6 /64 as one client: rotating the interface id gets no further than one address", async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 21; i++) statuses.push((await register(IPV6(i))).status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(20);
    expect(statuses.at(-1)).toBe(429);
    expect((await register("2001:db8:1:3::1")).status).toBe(201);
    const fresh = testServer(db);
    const links: number[] = [];
    for (let i = 1; i <= 21; i++) links.push((await newLink(fresh, `2001:db8:5:6:${i.toString(16)}::1`)).status);
    expect(links.filter((status) => status === 201)).toHaveLength(20);
    expect(links.at(-1)).toBe(429);
  });
});

describe("what the janitor keeps", () => {
  it("a link with a grant lives on while its app checks in: the caps, not the janitor, bound what a script can keep", async () => {
    const link = await linkDevice(server);
    await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealedLooking(65_536) });
    await connect(server, link.code);
    server.advance(29 * 86_400_000);
    await appCall(server, link, "POST", "/v1/snapshot/checked");
    await server.connector.sweep();
    expect(await db.prepare("SELECT COUNT(*) AS n FROM links WHERE id = ?").bind(link.id).first()).toEqual({ n: 1 });
  });
});

describe("the size the platform reports (security re-review 17.11.2026, finding 5)", () => {
  /** A D1 whose reads carry no `meta.size_after`, as a platform change could make it. */
  const silent = (inner: D1Database): D1Database => {
    type Plain = D1Statement & { raw: D1Statement };
    const strip = (statement: D1Statement): Plain => ({
      raw: statement,
      bind: (...values) => strip(statement.bind(...values)),
      first: (() => statement.first()) as D1Statement["first"],
      all: (async () => ({ results: (await statement.all()).results })) as D1Statement["all"],
      run: () => statement.run(),
    });
    return { prepare: (sql) => strip(inner.prepare(sql)), batch: (statements) => inner.batch(statements.map((one) => (one as Plain).raw)) };
  };

  it("is reported by Miniflare on the usage read", async () => {
    expect((await d1Store(db).usage()).bytes).toBeGreaterThan(0);
  });

  it("missing: the store says it doesn't know, new links and registrations are refused, and a line an alert watches says why", async () => {
    expect((await d1Store(silent(db)).usage()).bytes).toBeNull();
    const alerts: unknown[] = [];
    const blind = testServer(db, undefined, { store: d1Store(silent(db)), alert: (line) => alerts.push(line) });
    const refused = await newLink(blind);
    expect([refused.status, JSON.parse(refused.body).error]).toEqual([503, "connector_full"]);
    const registered = await blind.connector.fetch(
      request({ method: "POST", path: "/register", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://127.0.0.1/cb"] }), address: "192.0.2.30" }),
    );
    expect(registered.status).toBe(503);
    expect(alerts).toEqual([{ alert: "size_unknown" }, { alert: "size_unknown" }]);
  });
});

describe("the 3,000-link cap under racing creation (the re-review's C)", () => {
  it("50 concurrent POST /v1/link with 10 places left make exactly 10 links, and the count stays true", async () => {
    const own = await testDatabase();
    try {
      const racing = testServer(own.db);
      await own.db.prepare("UPDATE totals SET links = 2990").run();
      const results = await Promise.all(Array.from({ length: 50 }, (_, i) => newLink(racing, `198.51.100.${i + 1}`)));
      expect(results.filter((one) => one.status === 201)).toHaveLength(10);
      expect(results.filter((one) => one.status === 503)).toHaveLength(40);
      expect(await own.db.prepare("SELECT (SELECT links FROM totals) AS counted, (SELECT COUNT(*) FROM links) AS real").first()).toEqual({ counted: 3000, real: 10 });
    } finally {
      await own.dispose();
    }
  });
});

describe("deleting a link among many open codes (the re-review's N)", () => {
  it("reads a handful of rows: the delete and the cascade use pending_by_link", async () => {
    const own = await testDatabase();
    try {
      const m = metered(own.db);
      const many = testServer(m.db);
      for (let i = 0; i < 200; i++) expect((await newLink(many, `203.0.113.${i % 250}`)).status).toBe(201);
      const target = await linkDevice(many);
      const plan = await own.db.prepare("EXPLAIN QUERY PLAN DELETE FROM pending WHERE link_id = ?").bind(target.id).all<{ detail: string }>();
      expect(plan.results.map((row) => row.detail).join(" ")).toContain("pending_by_link");
      const before = m.totals.read;
      expect((await appCall(many, target, "DELETE", "/v1/link")).status).toBe(204);
      expect(m.totals.read - before).toBeLessThan(50);
    } finally {
      await own.dispose();
    }
  }, 120_000);
});
