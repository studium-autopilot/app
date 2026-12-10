/**
 * One refresh token sent several times at once: a client whose parallel calls each refresh after a 401 (the MCP SDK does), or
 * claude.ai. The rule is the prototype's (`mcp-oauth.mjs`, three reviews): the token redeemed last gets at most two more pairs
 * (`REPLAYS` in `oauth/grantTokens.ts`), and any use after that ends the grant, whether it comes later or at once with the
 * others. Two refreshes of one grant are told apart by its version, so each request sees the writes that landed before its
 * read: three at once always fit, and whether a fourth ends the grant or runs out of retries (503) depends only on when it reads.
 * Every test here holds in every order; the second forces the order in which a fourth ends the grant.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ConnectorStore, HttpResponse } from "@studium-autopilot/connector";
import { d1Store, type D1Database } from "./d1Store";
import { CLAUDE, connect, json, linkDevice, mcpCall, testDatabase, testServer, tokenCall, upload, type TestServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

/** The redeemed token and its two replays. */
const PAIRS = 3;

const refresh = (server: TestServer, token: string) => tokenCall(server, { grant_type: "refresh_token", refresh_token: token, client_id: CLAUDE });
const listed = async (server: TestServer, access: string) => (await mcpCall(server, access, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status;
const ended = async (grant: string) => (await db.prepare("SELECT ended_at FROM grants WHERE id = ?").bind(grant).first<{ ended_at: number | null }>())?.ended_at ?? null;

/**
 * The D1 store, except that once `armed`, the `late`th read of a grant waits until `PAIRS` refreshes have written: that request
 * reads after all the others wrote, as a busy machine may schedule it.
 */
function lateReader(late: number) {
  const store = d1Store(db);
  const state = { armed: false, reads: 0, writes: 0 };
  let release = () => undefined as void;
  const written = new Promise<void>((done) => (release = done));
  const gated: ConnectorStore = {
    ...store,
    async grant(id) {
      if (state.armed && ++state.reads === late) await written;
      return store.grant(id);
    },
    async updateTokens(...args) {
      const changed = await store.updateTokens(...args);
      if (state.armed && changed && ++state.writes === PAIRS) release();
      return changed;
    },
  };
  return { gated, state };
}

async function connected(server: TestServer) {
  const link = await linkDevice(server);
  await upload(server, link);
  const tokens = await connect(server, link.code);
  return { ...tokens, grant: tokens.access_token.split(".")[0] as string };
}

const accessTokens = (answers: HttpResponse[]) => answers.filter((one) => one.status === 200).map((one) => json(one).access_token as string);

describe("one refresh token at once", () => {
  it("three times: each gets a pair, and every token handed out works", async () => {
    const server = testServer(db);
    const { refresh_token, grant } = await connected(server);
    const answers = await Promise.all(Array.from({ length: PAIRS }, () => refresh(server, refresh_token)));
    expect(answers.map((one) => one.status)).toEqual([200, 200, 200]);
    for (const access of accessTokens(answers)) expect(await listed(server, access)).toBe(200);
    expect(await ended(grant)).toBeNull();
  });

  it("a fourth use ends the grant and every token it handed out, one after the other as at once", async () => {
    const steady = testServer(db);
    const one = await connected(steady);
    const inTurn: HttpResponse[] = [];
    for (let i = 0; i <= PAIRS; i++) inTurn.push(await refresh(steady, one.refresh_token));
    expect(inTurn.map((answer) => answer.status)).toEqual([200, 200, 200, 400]);
    for (const access of accessTokens(inTurn)) expect(await listed(steady, access)).toBe(401);
    expect(await ended(one.grant)).toEqual(expect.any(Number));

    const { gated, state } = lateReader(PAIRS + 1);
    const busy = testServer(db, undefined, { store: gated });
    const other = await connected(busy);
    state.armed = true;
    const atOnce = await Promise.all(Array.from({ length: PAIRS + 1 }, () => refresh(busy, other.refresh_token)));
    expect(atOnce.map((answer) => answer.status).sort()).toEqual([200, 200, 200, 400]);
    for (const access of accessTokens(atOnce)) expect(await listed(busy, access)).toBe(401);
    expect(await ended(other.grant)).toEqual(expect.any(Number));
  });

  it("eight times: at most three pairs; the rest retry later or end the grant, and an ended grant's tokens all fail", async () => {
    const server = testServer(db);
    const { refresh_token, grant } = await connected(server);
    const answers = await Promise.all(Array.from({ length: 8 }, () => refresh(server, refresh_token)));
    const statuses = answers.map((one) => one.status);
    for (const status of statuses) expect([200, 400, 503]).toContain(status);
    const issued = accessTokens(answers);
    expect(issued.length).toBeGreaterThan(0);
    expect(issued.length).toBeLessThanOrEqual(PAIRS);
    const over = statuses.includes(400);
    for (const access of issued) expect(await listed(server, access)).toBe(over ? 401 : 200);
    expect((await ended(grant)) !== null).toBe(over);
  });
});
