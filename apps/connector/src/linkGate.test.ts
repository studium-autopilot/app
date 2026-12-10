/**
 * Phase 3's gate on `POST /v1/link` (the verifier's 18.11.2026): credentials were free, 15 at their limits used up D1's day, and a
 * credential deleted could be made again. Now a new link needs the connector's invite, a Worker secret, checked before anything
 * reaches D1 (docs/connector.md › Limits).
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { d1Store, type D1Database } from "./d1Store";
import { metered } from "./testingAttacks";
import { base64url, INVITE, json, MONDAY_MS, request, testDatabase, testServer, type TestServer } from "./testing";

const DAY_MS = 86_400_000;

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

let meter: ReturnType<typeof metered>;
let server: TestServer;
beforeEach(async () => {
  meter = metered(db);
  server = testServer(db, undefined, { store: d1Store(meter.db) });
  await db.prepare("UPDATE totals SET link_day = 0, links_today = 0").run();
});

let sent = 0;
/** Each from its own address: the per-address limit is not what is tested here. */
const createLink = (target: TestServer, fields: Record<string, unknown>) =>
  target.connector.fetch(
    request({
      method: "POST",
      path: "/v1/link",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: base64url(randomBytes(32)), upload_secret: base64url(randomBytes(32)), ...fields }),
      address: `198.18.${++sent >> 8}.${sent & 255}`,
    }),
  );

describe("the invite", () => {
  it("missing, wrong by one character, another type or another length: 403 with a clear message, no row read or written", async () => {
    const wrong = `${INVITE.slice(0, -1)}${INVITE.endsWith("A") ? "B" : "A"}`;
    for (const fields of [{}, { invite: wrong }, { invite: 42 }, { invite: "" }, { invite: `${INVITE}x` }, { invite: INVITE.slice(1) }]) {
      const before = { ...meter.totals };
      const refused = await createLink(server, fields);
      expect([refused.status, json(refused).error], JSON.stringify(fields)).toEqual([403, "invite_required"]);
      expect(json(refused).message).toMatch(/needs this connector's invite/);
      expect(meter.totals).toEqual(before);
    }
  });

  it("the right one creates the link", async () => {
    expect((await createLink(server, { invite: INVITE })).status).toBe(201);
  });

  it("without an invite configured no link is made, and the alert says why", async () => {
    const alerts: unknown[] = [];
    const unset = testServer(db, undefined, { store: d1Store(meter.db), invite: null, alert: (line) => alerts.push(line) });
    const before = { ...meter.totals };
    const refused = await createLink(unset, { invite: INVITE });
    expect([refused.status, json(refused).error]).toEqual([403, "invite_required"]);
    expect(meter.totals).toEqual(before);
    expect(alerts).toEqual([{ alert: "invite_unset" }]);
  });

  it("is checked before the request's other fields", async () => {
    expect((await createLink(server, { key: "short" })).status).toBe(403);
    expect((await createLink(server, { invite: INVITE, key: "short" })).status).toBe(400);
  });
});

const PER_DAY = 300;
const day = (target = server) => Math.floor(target.now() / DAY_MS);
const madeToday = (n: number, on = day()) => db.prepare("UPDATE totals SET link_day = ?, links_today = ?").bind(on, n).run();
const daily = () => db.prepare("SELECT link_day, links_today FROM totals").first();
const linkCount = async () => (await db.prepare("SELECT COUNT(*) AS n FROM links").first<{ n: number }>())?.n ?? 0;

describe("new links a UTC day, for everyone together", () => {
  it("the 300th is made; the next is refused until 00:00 UTC without a write, with an alert", async () => {
    const alerts: unknown[] = [];
    const watched = testServer(db, undefined, { store: d1Store(meter.db), alert: (line) => alerts.push(line) });
    await madeToday(PER_DAY - 1);
    expect((await createLink(watched, { invite: INVITE })).status).toBe(201);
    const before = { ...meter.totals };
    const links = await linkCount();
    const refused = await createLink(watched, { invite: INVITE });
    const retry = Math.ceil((DAY_MS - (watched.now() % DAY_MS)) / 1000);
    expect([refused.status, json(refused), refused.headers["retry-after"]]).toEqual([503, { error: "links_today", retry_after: retry }, `${retry}`]);
    expect(meter.totals.written).toBe(before.written);
    expect(await linkCount()).toBe(links);
    expect(alerts).toEqual([{ alert: "links_today", links: PER_DAY }]);
    watched.advance(retry * 1000);
    expect((await createLink(watched, { invite: INVITE })).status).toBe(201);
    expect(await daily()).toEqual({ link_day: day(watched), links_today: 1 });
  });

  it("a link deleted and made again counts again", async () => {
    await madeToday(PER_DAY - 2);
    const secret = base64url(randomBytes(32));
    const made = json(await createLink(server, { invite: INVITE, upload_secret: secret }));
    const deleted = await server.connector.fetch(request({ method: "DELETE", path: "/v1/link", headers: { authorization: `Bearer ${made.link_id as string}.${secret}` } }));
    expect(deleted.status).toBe(204);
    expect((await createLink(server, { invite: INVITE })).status).toBe(201);
    expect((await createLink(server, { invite: INVITE })).status).toBe(503);
  });

  it("of 50 at once with 5 places left, 5 are made: the cap is checked by the transaction that inserts", async () => {
    await madeToday(PER_DAY - 5);
    const links = await linkCount();
    const answers = await Promise.all(Array.from({ length: 50 }, () => createLink(server, { invite: INVITE })));
    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(5);
    expect(answers.filter((answer) => answer.status === 503 && json(answer).error === "links_today")).toHaveLength(45);
    expect(await linkCount()).toBe(links + 5);
    expect(await daily()).toEqual({ link_day: day(), links_today: PER_DAY });
  });

  it("midnight: 3 stamped on day d+1, then 1 stamped on day d, and the count stays at d+1 with 3", async () => {
    const after = testServer(db, MONDAY_MS + DAY_MS, { store: d1Store(meter.db) });
    for (let i = 0; i < 3; i++) expect((await createLink(after, { invite: INVITE })).status).toBe(201);
    expect((await createLink(server, { invite: INVITE })).status).toBe(201);
    expect(await daily()).toEqual({ link_day: day(after), links_today: 3 });
  });

  it("costs no row more: a new link still writes 7", async () => {
    const before = meter.totals.written;
    expect((await createLink(server, { invite: INVITE })).status).toBe(201);
    expect(meter.totals.written - before).toBe(7);
  });
});
