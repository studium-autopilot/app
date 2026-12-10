/**
 * When D1 refuses writes for the rest of the day (Free: past 100,000 rows written, until 00:00 UTC; security review 17.11.2026,
 * finding 2). A refresh threw, so the Worker crashed with a 500 page, and every student was out within the hour. Anonymous
 * requests can no longer write that much; if D1 refuses anyway, every endpoint answers cleanly and logs a line an alert watches,
 * and what needs no write keeps working: live tokens until they expire, the consent page.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { d1Store, type D1Database, type D1Statement } from "./d1Store";
import { authorizeQuery, CLAUDE, connect, INVITE, json, linkDevice, mcpCall, newCode, openConsent, pkce, request, submitCode, testDatabase, testServer, tokenCall, upload } from "./testing";

let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, dispose } = await testDatabase()));
afterAll(() => dispose());

/** `db` whose writes fail once `down` is set, as D1 Free's do past the day's rows written. */
function quota(db: D1Database) {
  const state = { down: false };
  const isWrite = (sql: string) => /^\s*(INSERT|UPDATE|DELETE)/i.test(sql);
  type Guarded = D1Statement & { raw: D1Statement; sql: string };
  const wrap = (statement: D1Statement, sql: string): Guarded => {
    const guard = () => {
      if (state.down && isWrite(sql)) throw new Error("D1_ERROR: daily rows written limit exceeded");
    };
    return {
      raw: statement,
      sql,
      bind: (...values) => wrap(statement.bind(...values), sql),
      first: (async () => (guard(), statement.first())) as D1Statement["first"],
      all: (async () => (guard(), statement.all())) as D1Statement["all"],
      run: async () => (guard(), statement.run()),
    };
  };
  const wrapped: D1Database = {
    prepare: (sql) => wrap(db.prepare(sql), sql),
    batch: async (statements) => {
      const all = statements as Guarded[];
      if (state.down && all.some((one) => isWrite(one.sql))) throw new Error("D1_ERROR: daily rows written limit exceeded");
      return db.batch(all.map((one) => one.raw));
    },
  };
  return { db: wrapped, state };
}

describe("D1 writes exhausted", () => {
  it("refresh answers 503 temporarily_unavailable and logs an alert; the live token works for its hour", async () => {
    const q = quota(raw);
    const alerts: unknown[] = [];
    const server = testServer(raw, undefined, { store: d1Store(q.db), alert: (line) => alerts.push(line) });
    const link = await linkDevice(server);
    await upload(server, link);
    const tokens = await connect(server, link.code);
    const code = await newCode(server, link);

    q.state.down = true;
    const overview = () => mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "overview", arguments: {} } });
    expect((await overview()).status).toBe(200);
    const refreshed = await tokenCall(server, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: CLAUDE });
    expect([refreshed.status, json(refreshed).error, refreshed.headers["retry-after"]]).toEqual([503, "temporarily_unavailable", "3600"]);
    expect(alerts).toEqual([{ alert: "failed", endpoint: "/token" }]);

    const linking = await server.connector.fetch(request({ method: "POST", path: "/v1/link", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite: INVITE }) }));
    expect(linking.status).toBe(400);
    const { session } = await openConsent(server, authorizeQuery(pkce()));
    expect(session).not.toBeNull();
    const signIn = await submitCode(server, session as string, code);
    expect([signIn.status, signIn.headers.location]).toEqual([400, undefined]);
    expect(signIn.body).toContain("Etwas ist schiefgegangen");
    expect(alerts).toContainEqual({ alert: "failed", endpoint: "/authorize" });

    server.advance(3_600_001);
    expect((await overview()).status).toBe(401);
  });
});
