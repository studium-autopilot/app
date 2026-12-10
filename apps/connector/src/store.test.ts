/**
 * Encryption at rest and deletion, on the real D1 store: the sealed snapshot opens only with a live token of a grant of its link;
 * D1 holds ciphertext, wrapped keys and hashes, nothing a dump could read; Trennen, revocation and the janitor leave no row.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  appCall,
  base64url,
  CLAUDE,
  connect,
  demoSnapshot,
  json,
  linkDevice,
  newCode,
  request,
  testDatabase,
  testServer,
  tokenCall,
  toolCall,
  upload,
  type TestServer,
} from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

const TABLES = ["links", "grants", "pending", "clients"];
/** The tables' values: a column's name is schema, not something a row stores (`links.plan` is named as the snapshot's key `plan`). */
async function dump(): Promise<string> {
  const rows: Record<string, unknown[]> = {};
  for (const table of TABLES) rows[table] = (await db.prepare(`SELECT * FROM ${table}`).all()).results.map((row) => Object.values(row as object));
  return JSON.stringify(rows);
}
const rowCount = async (sql: string, ...values: unknown[]) => ((await db.prepare(sql).bind(...values).first<{ n: number }>())?.n ?? -1) as number;
const structured = async (response: Promise<{ status: number; body: string }>) => {
  const answer = await response;
  return { status: answer.status, result: answer.status === 200 ? (JSON.parse(answer.body).result as { isError?: boolean; structuredContent?: Record<string, unknown> }) : null };
};

describe("the snapshot at rest", () => {
  it("is readable only with a live token of a grant of its link; another grant's token fails", async () => {
    const mine = await linkDevice(server);
    const theirs = await linkDevice(server);
    const snapshot = await demoSnapshot();
    await upload(server, mine, { ...snapshot, todos: [{ text: "Mein Testvorhaben", done: false }] });
    await upload(server, theirs, { ...snapshot, todos: [{ text: "Fremdes Testvorhaben", done: false }] });
    const me = await connect(server, mine.code);
    const them = await connect(server, theirs.code);

    const own = await structured(toolCall(server, me.access_token, "todos"));
    expect(own.result?.structuredContent?.todos).toEqual([{ text: "Mein Testvorhaben" }]);
    expect((await structured(toolCall(server, them.access_token, "todos"))).result?.structuredContent?.todos).toEqual([{ text: "Fremdes Testvorhaben" }]);

    // Their secret under my grant's id, my secret under theirs, a refresh token as bearer: none opens anything.
    const [myGrant, mySecret] = me.access_token.split(".") as [string, string];
    const [theirGrant, theirSecret] = them.access_token.split(".") as [string, string];
    for (const forged of [`${myGrant}.${theirSecret}`, `${theirGrant}.${mySecret}`, me.refresh_token, `${myGrant}.${"A".repeat(43)}`]) {
      expect((await toolCall(server, forged, "todos")).status, forged).toBe(401);
    }
  });

  it("sealed with another key, the upload can't be read: the tools say so instead of answering", async () => {
    const link = await linkDevice(server);
    const tokens = await connect(server, link.code);
    await upload(server, { ...link, key: new Uint8Array(32).fill(9) });
    const read = await structured(toolCall(server, tokens.access_token, "overview"));
    expect(read.result?.isError).toBe(true);
    expect(JSON.stringify(read.result)).toContain("not_available");
  });

  it("D1 holds only ciphertext and hashes: a dump has no plaintext key or text of the demo, and no secret", async () => {
    const link = await linkDevice(server);
    const snapshot = await demoSnapshot();
    await upload(server, link);
    const tokens = await connect(server, link.code);
    const pending = await newCode(server, link);
    const refreshed = json(await tokenCall(server, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: CLAUDE }));
    const rows = await dump();

    const plaintext = [
      ...Object.keys(snapshot).map((key) => `"${key}"`),
      snapshot.profile.programme.name,
      ...snapshot.lessons.slice(0, 20).map((lesson) => lesson.title),
      ...snapshot.modules.slice(0, 20).map((module) => module.name),
      ...snapshot.todos.map((todo) => todo.text),
    ].filter((text) => text.length >= 5);
    const secrets = [
      base64url(link.key),
      Buffer.from(link.key).toString("hex"),
      Buffer.from(link.key).toString("base64"),
      link.credential,
      link.credential.split(".")[1] as string,
      link.code,
      link.code.replace(/-/g, ""),
      pending,
      pending.replace(/-/g, ""),
      tokens.access_token,
      tokens.refresh_token,
      refreshed.access_token as string,
      refreshed.refresh_token as string,
      (tokens.access_token.split(".")[1] as string),
    ];
    for (const text of [...plaintext, ...secrets]) expect(rows.includes(text), text).toBe(false);
    expect(rows).toContain(link.id);
    // The stored snapshot is the sealed blob: version byte 1, IV, ciphertext; nothing else of it.
    const stored = await db.prepare("SELECT snapshot FROM links WHERE id = ?").bind(link.id).first<{ snapshot: string }>();
    expect(Buffer.from(stored?.snapshot ?? "", "base64")[0]).toBe(1);
  });
});

describe("deletion", () => {
  it("Trennen of one grant deletes its row at once; the next call gets 401", async () => {
    const link = await linkDevice(server);
    await upload(server, link);
    const tokens = await connect(server, link.code);
    const grantId = tokens.access_token.split(".")[0] as string;
    expect(await rowCount("SELECT COUNT(*) AS n FROM grants WHERE id = ?", grantId)).toBe(1);
    expect((await appCall(server, link, "DELETE", `/v1/link/grant/${grantId}`)).status).toBe(204);
    expect(await rowCount("SELECT COUNT(*) AS n FROM grants WHERE id = ?", grantId)).toBe(0);
    expect((await toolCall(server, tokens.access_token, "overview")).status).toBe(401);
    expect((await appCall(server, link, "DELETE", `/v1/link/grant/${grantId}`)).status).toBe(404);
  });

  it("revocation by the client deletes an acknowledged grant's row, and leaves an unacknowledged one's tombstone without a key", async () => {
    const link = await linkDevice(server);
    const revoke = (token: string) =>
      server.connector.fetch(request({ method: "POST", path: "/revoke", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `token=${token}` }));
    const seen = await connect(server, link.code);
    const seenId = seen.access_token.split(".")[0] as string;
    expect((await appCall(server, link, "POST", `/v1/link/grant/${seenId}/acknowledge`)).status).toBe(204);
    await revoke(seen.access_token);
    expect(await rowCount("SELECT COUNT(*) AS n FROM grants WHERE id = ?", seenId)).toBe(0);
    const unseen = await connect(server, await newCode(server, link));
    const unseenId = unseen.access_token.split(".")[0] as string;
    await revoke(unseen.access_token);
    expect(await rowCount("SELECT COUNT(*) AS n FROM grants WHERE id = ? AND ended_at IS NOT NULL AND tokens NOT LIKE '%\"key\"%'", unseenId)).toBe(1);
  });

  it("Alle trennen und löschen deletes the link, its snapshot, grants and codes; the app then sees 404", async () => {
    const link = await linkDevice(server);
    await upload(server, link);
    await connect(server, link.code);
    await newCode(server, link);
    expect((await appCall(server, link, "DELETE", "/v1/link")).status).toBe(204);
    for (const table of ["links WHERE id = ?", "grants WHERE link_id = ?", "pending WHERE link_id = ?"]) {
      expect(await rowCount(`SELECT COUNT(*) AS n FROM ${table}`, link.id), table).toBe(0);
    }
    expect((await appCall(server, link, "GET", "/v1/link")).status).toBe(404);
  });

  it("the janitor deletes what nobody ended: idle links, unused links and clients, expired grants and codes", async () => {
    const quiet = await linkDevice(server);
    await upload(server, quiet);
    const quietTokens = await connect(server, quiet.code);
    const unpaired = await linkDevice(server);
    const active = await linkDevice(server);
    await upload(server, active);
    const activeTokens = await connect(server, active.code);
    const client = json(await server.connector.fetch(request({ method: "POST", path: "/register", body: JSON.stringify({ redirect_uris: ["https://tool.example/cb"] }) }))).client_id as string;

    server.advance(2 * 86_400_000);
    await server.connector.sweep();
    expect(await rowCount("SELECT COUNT(*) AS n FROM links WHERE id = ?", unpaired.id)).toBe(0);
    expect(await rowCount("SELECT COUNT(*) AS n FROM pending WHERE link_id = ?", unpaired.id)).toBe(0);
    expect(await rowCount("SELECT COUNT(*) AS n FROM clients WHERE id = ?", client)).toBe(0);
    expect(await rowCount("SELECT COUNT(*) AS n FROM links WHERE id IN (?, ?)", quiet.id, active.id)).toBe(2);

    // 29 more days: the active link checked in and refreshed, the quiet one did neither.
    server.advance(27 * 86_400_000);
    expect((await appCall(server, active, "POST", "/v1/snapshot/checked")).status).toBe(200);
    expect((await tokenCall(server, { grant_type: "refresh_token", refresh_token: activeTokens.refresh_token, client_id: CLAUDE })).status).toBe(200);
    server.advance(2 * 86_400_000);
    const counts = await server.connector.sweep();
    expect(counts.links).toBeGreaterThanOrEqual(1);
    expect(await rowCount("SELECT COUNT(*) AS n FROM links WHERE id = ?", quiet.id)).toBe(0);
    expect(await rowCount("SELECT COUNT(*) AS n FROM grants WHERE link_id = ?", quiet.id)).toBe(0);
    expect((await toolCall(server, quietTokens.access_token, "todos")).status).toBe(401);
    expect(await rowCount("SELECT COUNT(*) AS n FROM grants WHERE link_id = ?", active.id)).toBe(1);
  });

  it("a grant in use has no end: refreshed every 25 days it still works after a year, and goes 30 days after its last refresh", async () => {
    const link = await linkDevice(server);
    await upload(server, link);
    let tokens = await connect(server, link.code);
    for (let day = 25; day <= 375; day += 25) {
      server.advance(25 * 86_400_000);
      expect((await appCall(server, link, "POST", "/v1/snapshot/checked")).status).toBe(200);
      await server.connector.sweep();
      const answer = await tokenCall(server, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: CLAUDE });
      expect(answer.status, `day ${day}`).toBe(200);
      tokens = { ...tokens, ...(json(answer) as { access_token: string; refresh_token: string }) };
    }
    expect((await toolCall(server, tokens.access_token, "todos")).status).toBe(200);
    server.advance(30 * 86_400_000 + 1);
    expect((await appCall(server, link, "POST", "/v1/snapshot/checked")).status).toBe(200);
    await server.connector.sweep();
    expect(await rowCount("SELECT COUNT(*) AS n FROM grants WHERE link_id = ? AND ended_at IS NULL", link.id)).toBe(0);
    expect((await tokenCall(server, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: CLAUDE })).status).toBe(400);
  });
});
