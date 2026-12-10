/**
 * A phished grant that erases its own trace (security re-review 17.11.2026, finding 3). The grant read every tool and then revoked
 * itself; its row was deleted, so the app's `GET /v1/link` and heartbeat listed no connection and the "Neue Verbindung" notice
 * never came. Now a grant the app hasn't acknowledged leaves its tombstone (client, kind, times, `ended`) when it ends by
 * `/revoke`, by a reused refresh token or by the janitor: the key material goes, the row stays until the app acknowledges it.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { d1Store, type D1Database } from "./d1Store";
import { metered, toolText } from "./testingAttacks";
import { appCall, CLAUDE, connect, form, json, linkDevice, newCode, request, testDatabase, testServer, tokenCall, upload, type TestLink, type TestServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
let meter: ReturnType<typeof metered>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  meter = metered(db);
  server = testServer(db, undefined, { store: d1Store(meter.db) });
});

const revoke = (token: string, clientId = CLAUDE) =>
  server.connector.fetch(request({ method: "POST", path: "/revoke", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form({ token, client_id: clientId }) }));
const connections = async (link: TestLink, method = "GET", path = "/v1/link") => json(await appCall(server, link, method, path)).connections as Record<string, unknown>[];
const rowOf = (grant: string) => db.prepare("SELECT tokens, ended_at, acknowledged_at FROM grants WHERE id = ?").bind(grant).first<{ tokens: string; ended_at: number | null; acknowledged_at: number | null }>();
const EMPTY = { access: [], refresh: [], redeemed: null, issued: [] };

describe("a grant the app hasn't acknowledged", () => {
  it("reads everything and revokes itself: the app still sees it, new and ended, and its tokens open nothing", async () => {
    const link = await linkDevice(server);
    expect((await upload(server, link)).status).toBe(200);
    const stolen = await connect(server, link.code);
    const grant = stolen.access_token.split(".")[0] as string;
    const read: Record<string, number> = {};
    for (const tool of ["overview", "study_progress", "dates", "timetable"]) read[tool] = (await toolText(server, stolen.access_token, tool)).text.length;
    expect(read.study_progress).toBeGreaterThan(1_000);
    const since = server.now();
    server.advance(5_000);
    const before = meter.totals.written;
    expect((await revoke(stolen.refresh_token)).status).toBe(200);
    expect(meter.totals.written - before).toBe(1);
    const tombstone = { id: grant, client: "claude.ai", kind: "web", since, refreshed: since, new: true, ended: server.now() };
    expect(await connections(link)).toEqual([tombstone]);
    expect(await connections(link, "POST", "/v1/snapshot/checked")).toEqual([tombstone]);
    server.advance(61_000);
    expect(json(await upload(server, link)).connections).toEqual([tombstone]);
    expect((await toolText(server, stolen.access_token, "overview")).status).toBe(401);
    expect((await tokenCall(server, { grant_type: "refresh_token", refresh_token: stolen.refresh_token, client_id: CLAUDE })).status).toBe(400);
    const row = await rowOf(grant);
    expect(JSON.parse(row?.tokens ?? "")).toEqual(EMPTY);
    expect(row?.ended_at).toBe(tombstone.ended);
  });

  it("keeps its tombstone until the app acknowledges it, which deletes it (1 row); meanwhile it holds one of the three places", async () => {
    const link = await linkDevice(server);
    const first = await connect(server, link.code);
    const grant = first.access_token.split(".")[0] as string;
    await revoke(first.access_token);
    await connect(server, await newCode(server, link));
    await connect(server, await newCode(server, link));
    const code = await newCode(server, link);
    await expect(connect(server, code)).rejects.toThrow(/no code: 400/);
    const before = meter.totals.written;
    expect((await appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(204);
    expect(meter.totals.written - before).toBe(1);
    expect(await rowOf(grant)).toBeNull();
    expect((await connections(link)).map((one) => one.id)).not.toContain(grant);
    expect((await appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(404);
    await connect(server, await newCode(server, link));
  });

  it("whose refresh token is reused (a thief) ends into a tombstone too", async () => {
    const link = await linkDevice(server);
    const tokens = await connect(server, link.code);
    let token = tokens.refresh_token;
    const old: string[] = [];
    for (let i = 0; i < 2; i++) {
      old.push(token);
      token = json(await tokenCall(server, { grant_type: "refresh_token", refresh_token: token, client_id: CLAUDE })).refresh_token as string;
    }
    expect((await tokenCall(server, { grant_type: "refresh_token", refresh_token: old[0] as string, client_id: CLAUDE })).status).toBe(400);
    expect(await connections(link)).toEqual([expect.objectContaining({ new: true, ended: server.now() })]);
    expect((await tokenCall(server, { grant_type: "refresh_token", refresh_token: token, client_id: CLAUDE })).status).toBe(400);
  });

  it("past 30 days without a refresh: the janitor leaves its tombstone, and the link with it; an acknowledged one goes whole", async () => {
    const own = await testDatabase();
    try {
      const janitorServer = testServer(own.db);
      const link = await linkDevice(janitorServer);
      const unseen = await connect(janitorServer, link.code);
      const seen = await connect(janitorServer, await newCode(janitorServer, link));
      const seenGrant = seen.access_token.split(".")[0] as string;
      expect((await appCall(janitorServer, link, "POST", `/v1/link/grant/${seenGrant}/acknowledge`)).status).toBe(204);
      for (let day = 0; day < 31; day++) {
        janitorServer.advance(86_400_000);
        await appCall(janitorServer, link, "POST", "/v1/snapshot/checked");
      }
      await janitorServer.connector.sweep();
      const listed = json(await appCall(janitorServer, link, "GET", "/v1/link")).connections as Record<string, unknown>[];
      expect(listed).toEqual([expect.objectContaining({ id: unseen.access_token.split(".")[0], new: true, ended: janitorServer.now() })]);
      const rows = await own.db.prepare("SELECT tokens FROM grants").all<{ tokens: string }>();
      expect(rows.results.map((row) => JSON.parse(row.tokens))).toEqual([EMPTY]);
    } finally {
      await own.dispose();
    }
  });
});

describe("a grant the app has acknowledged", () => {
  it("is deleted whole when it revokes itself (1 row): the app showed it already", async () => {
    const link = await linkDevice(server);
    const tokens = await connect(server, link.code);
    const grant = tokens.access_token.split(".")[0] as string;
    expect((await appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(204);
    const before = meter.totals.written;
    await revoke(tokens.refresh_token);
    expect(meter.totals.written - before).toBe(1);
    expect(await rowOf(grant)).toBeNull();
    expect(await connections(link)).toEqual([]);
  });
});

describe("acknowledge (the re-review's I)", () => {
  it("needs the link's credential; another link, an access token or nothing is refused", async () => {
    const a = await linkDevice(server);
    const b = await linkDevice(server);
    const tokens = await connect(server, a.code);
    const grant = tokens.access_token.split(".")[0] as string;
    const call = (authorization?: string) =>
      server.connector.fetch(request({ method: "POST", path: `/v1/link/grant/${grant}/acknowledge`, headers: authorization ? { authorization } : {} }));
    const statuses = {
      none: (await call()).status,
      otherLink: (await call(`Bearer ${b.credential}`)).status,
      accessToken: (await call(`Bearer ${tokens.access_token}`)).status,
      withOrigin: (await server.connector.fetch(request({ method: "POST", path: `/v1/link/grant/${grant}/acknowledge`, headers: { authorization: `Bearer ${a.credential}`, origin: "https://evil.dev" } }))).status,
      own: (await call(`Bearer ${a.credential}`)).status,
    };
    expect(statuses).toEqual({ none: 401, otherLink: 404, accessToken: 404, withOrigin: 403, own: 204 });
  });
});
