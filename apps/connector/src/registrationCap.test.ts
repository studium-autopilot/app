/**
 * A cap on `/register` for everyone together (third security review, 18.11.2026). App Attest can never cover `/register`, since
 * CLIs sign in through it, and the per-address limit lives in each isolate's memory: a botnet could spend D1's whole day on
 * registrations. Now at most 5,000 register a UTC day (D1's day), counted in D1 by the transaction that inserts, so they take at
 * most 20 % of the day's 100,000 rows; past it `/register` answers RFC 7591's error with the way out (docs/connector.md › Limits).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { d1Store, type D1Database } from "./d1Store";
import { metered } from "./testingAttacks";
import { json, MONDAY_MS, request, testDatabase, testServer, type TestServer } from "./testing";

const PER_DAY = 5_000;
const DAILY_WRITES = 100_000;
const DAY_MS = 86_400_000;

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

let meter: ReturnType<typeof metered>;
let server: TestServer;
let sent = 0;
beforeEach(async () => {
  meter = metered(db);
  server = testServer(db, undefined, { store: d1Store(meter.db) });
  await db.batch([db.prepare("UPDATE totals SET clients = 0, registration_day = 0, registrations = 0"), db.prepare("DELETE FROM clients")]);
});

/** Each from its own address: the per-address limit is not what is tested here. */
const register = (target = server) =>
  target.connector.fetch(
    request({ method: "POST", path: "/register", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://127.0.0.1/cb"] }), address: `198.51.${++sent >> 8}.${sent & 255}` }),
  );
const today = () => Math.floor(server.now() / DAY_MS);
const already = (n: number) => db.prepare("UPDATE totals SET registration_day = ?, registrations = ?").bind(today(), n).run();
const clients = async () => (await db.prepare("SELECT COUNT(*) AS n FROM clients").first<{ n: number }>())?.n;
const totals = () => db.prepare("SELECT clients, registration_day, registrations FROM totals").first();

describe("registered clients at once (the verifier's 18.11.: the janitor runs at :47, so a day whose writes ran out kept them)", () => {
  it("at 10,000 the next is refused without a write, whatever the day's count; the janitor's recount lets them in again", async () => {
    await db.prepare("UPDATE totals SET clients = 10000").run();
    const before = meter.totals.written;
    const refused = await register();
    expect([refused.status, json(refused).error, refused.headers["retry-after"]]).toEqual([503, "temporarily_unavailable", "3600"]);
    expect(json(refused).error_description).toMatch(/right now.*in an hour.*client metadata document/s);
    expect(meter.totals.written - before).toBe(0);
    await server.connector.sweepExpired();
    expect(await totals()).toMatchObject({ clients: 0 });
    expect((await register()).status).toBe(201);
    expect(await totals()).toMatchObject({ clients: 1 });
  });

  it("the count goes up with each registration and is taken afresh by the hourly and the daily janitor", async () => {
    for (let i = 0; i < 3; i++) expect((await register()).status).toBe(201);
    expect(await totals()).toMatchObject({ clients: 3 });
    await db.prepare("UPDATE totals SET clients = 500").run();
    await server.connector.sweepExpired();
    expect(await totals()).toMatchObject({ clients: 3 });
    server.advance(3_600_000);
    await server.connector.sweep();
    expect(await totals()).toMatchObject({ clients: 0 });
  });
});

describe("midnight (the verifier's repro of 18.11.)", () => {
  it("3 registrations stamped on day d+1, then 1 stamped on day d: the count stays at d+1 with 3", async () => {
    const after = testServer(db, MONDAY_MS + DAY_MS, { store: d1Store(meter.db) });
    const before = testServer(db, MONDAY_MS, { store: d1Store(meter.db) });
    for (let i = 0; i < 3; i++) expect((await register(after)).status).toBe(201);
    expect((await register(before)).status).toBe(201);
    expect(await totals()).toEqual({ clients: 4, registration_day: Math.floor(MONDAY_MS / DAY_MS) + 1, registrations: 3 });
  });

  it("a late one is checked against the new day's count: at its cap, it is refused", async () => {
    const after = testServer(db, MONDAY_MS + DAY_MS, { store: d1Store(meter.db) });
    await db.prepare("UPDATE totals SET registration_day = ?, registrations = ?").bind(Math.floor(MONDAY_MS / DAY_MS) + 1, PER_DAY).run();
    expect((await register(server)).status).toBe(503);
    expect((await register(after)).status).toBe(503);
    expect(await totals()).toMatchObject({ registration_day: Math.floor(MONDAY_MS / DAY_MS) + 1, registrations: PER_DAY });
  });
});

describe("registrations a UTC day", () => {
  it("the 5,000th goes in; the next is refused with RFC 7591's error, writes nothing and says what to do", async () => {
    await already(PER_DAY - 1);
    expect((await register()).status).toBe(201);
    const before = { rows: meter.totals.written, clients: await clients() };
    const refused = await register();
    expect(refused.status).toBe(503);
    expect(json(refused).error).toBe("temporarily_unavailable");
    expect(json(refused).error_description).toMatch(/tomorrow.*client metadata document/s);
    expect(Number(refused.headers["retry-after"])).toBe(Math.ceil((DAY_MS - (server.now() % DAY_MS)) / 1000));
    expect(meter.totals.written - before.rows).toBe(0);
    expect(await clients()).toBe(before.clients);
  });

  it("start again at 00:00 UTC", async () => {
    await already(PER_DAY);
    expect((await register()).status).toBe(503);
    server.advance(DAY_MS - (server.now() % DAY_MS));
    expect((await register()).status).toBe(201);
    expect(await db.prepare("SELECT registration_day, registrations FROM totals").first()).toEqual({ registration_day: today(), registrations: 1 });
  });

  it("of 50 at once with 10 places left, 10 go in: the cap is checked by the transaction that inserts", async () => {
    await already(PER_DAY - 10);
    const before = await clients();
    const answers = await Promise.all(Array.from({ length: 50 }, register));
    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(10);
    expect(answers.filter((answer) => answer.status === 503)).toHaveLength(40);
    expect((await clients()) ?? 0).toBe((before ?? 0) + 10);
  });

  it("a day of them, written and swept, takes about 20 % of D1's daily writes", async () => {
    const written = meter.totals.written;
    expect((await register()).status).toBe(201);
    const registering = meter.totals.written - written;
    server.advance(3_600_000);
    const swept = meter.totals.written;
    await server.connector.sweepExpired();
    // The delete, and the janitor's recount of the clients, 1 row a run whatever it deleted: 24 hourly runs and the daily one.
    const recount = 1;
    const deleting = meter.totals.written - swept - recount;
    expect([registering, deleting]).toEqual([3, 1]);
    const day = PER_DAY * (registering + deleting) + 25 * recount;
    expect(day).toBe(20_025);
    expect(day / DAILY_WRITES).toBeLessThan(0.201);
  });
});
