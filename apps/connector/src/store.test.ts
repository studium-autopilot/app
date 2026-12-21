/** Connector D1 store: snapshot sealing under K, grant isolation, Trennen, self-revoke tombstone, unlink and janitor. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  appCall,
  CLAUDE,
  connect,
  demoSnapshot,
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

const rowCount = async (sql: string, ...values: unknown[]) =>
  ((
    await db
      .prepare(sql)
      .bind(...values)
      .first<{ n: number }>()
  )?.n ?? -1) as number;

describe("snapshot sealing and grant auth", () => {
  it("isolates students' snapshots, rejects forged tokens, and refuses snapshots sealed with another key", async () => {
    const mine = await linkDevice(server);
    const theirs = await linkDevice(server);
    const snap = await demoSnapshot();
    await upload(server, mine, { ...snap, todos: [{ text: "Mein Testvorhaben", done: false }] });
    await upload(server, theirs, { ...snap, todos: [{ text: "Fremdes Testvorhaben", done: false }] });
    const me = await connect(server, mine.code);
    const them = await connect(server, theirs.code);
    const own = JSON.parse((await toolCall(server, me.access_token, "todos")).body).result;
    expect(own.structuredContent.todos).toEqual([{ text: "Mein Testvorhaben" }]);

    const [myGrant] = me.access_token.split(".") as [string, string];
    const [, theirSecret] = them.access_token.split(".") as [string, string];
    for (const forged of [`${myGrant}.${theirSecret}`, me.refresh_token])
      expect((await toolCall(server, forged, "todos")).status).toBe(401);

    server.advance(11 * 60_000);
    expect((await upload(server, { ...mine, key: new Uint8Array(32).fill(9) })).status).toBe(200);
    const bad = JSON.parse((await toolCall(server, me.access_token, "overview")).body).result;
    expect(bad.isError).toBe(true);
  });
});

describe("deletion and janitor", () => {
  it("deletes grants on Trennen, tombstones unacknowledged client revocations, deletes all on unlink, and sweeps idle links", async () => {
    const link = await linkDevice(server);
    await upload(server, link);
    const one = await connect(server, link.code);
    const oneId = one.access_token.split(".")[0]!;
    expect((await appCall(server, link, "DELETE", `/v1/link/grant/${oneId}`)).status).toBe(204);
    expect((await toolCall(server, one.access_token, "overview")).status).toBe(401);

    const unseen = await connect(server, await newCode(server, link));
    const unseenId = unseen.access_token.split(".")[0]!;
    await server.connector.fetch(
      request({
        method: "POST",
        path: "/revoke",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: `token=${unseen.access_token}`,
      }),
    );
    expect(
      await rowCount(
        "SELECT COUNT(*) AS n FROM grants WHERE id = ? AND ended_at IS NOT NULL AND tokens NOT LIKE '%\"key\"%'",
        unseenId,
      ),
    ).toBe(1);

    expect((await appCall(server, link, "DELETE", "/v1/link")).status).toBe(204);
    for (const table of ["links WHERE id = ?", "grants WHERE link_id = ?", "pending WHERE link_id = ?"]) {
      expect(await rowCount(`SELECT COUNT(*) AS n FROM ${table}`, link.id)).toBe(0);
    }

    const quiet = await linkDevice(server);
    const active = await linkDevice(server);
    await upload(server, quiet);
    await upload(server, active);
    const activeTokens = await connect(server, active.code);
    server.advance(29 * 86_400_000);
    expect((await appCall(server, active, "POST", "/v1/snapshot/checked")).status).toBe(200);
    expect(
      (
        await tokenCall(server, {
          grant_type: "refresh_token",
          refresh_token: activeTokens.refresh_token,
          client_id: CLAUDE,
        })
      ).status,
    ).toBe(200);
    server.advance(2 * 86_400_000);
    await server.connector.sweep();
    expect(await rowCount("SELECT COUNT(*) AS n FROM links WHERE id = ?", quiet.id)).toBe(0);
    expect(await rowCount("SELECT COUNT(*) AS n FROM links WHERE id = ?", active.id)).toBe(1);
  });
});
