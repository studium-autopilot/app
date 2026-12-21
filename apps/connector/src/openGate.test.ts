/** Core `open` PoW gate invariants: off unless configured, site-isolated switches, U-binding, single-use replay refusal, and daily cap. */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { linkClientData, solveWork, type WorkTerms } from "@studium-autopilot/connector/client";
import { newToken, openWork } from "@studium-autopilot/relay/testing";
import { createWorker, type Env, type Sources } from "./app";
import { checkedRegistry } from "./attesters";
import { d1Store, type D1Database } from "./d1Store";
import { base64url, INVITE, PEPPER, platform, testDatabase } from "./testing";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";

const NO_SOURCES = {
  central: { load: async () => ({ kind: "unavailable" }) },
  mensa: { plan: async () => ({ kind: "unavailable" }) },
} as unknown as Sources;
const worker = createWorker(() => NO_SOURCES);

let db: D1Database;
let disposeDb: () => Promise<void>;
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  ({ db, dispose: disposeDb } = await testDatabase());
  relay = await relayStorage();
});
afterAll(async () => {
  await disposeDb();
  await relay.mf.dispose();
});

const envWith = (switches: Partial<Env>): Env =>
  ({
    DB: db,
    RELAY: relay.db,
    SYNC: relay.r2,
    PEPPER: base64url(PEPPER),
    INVITE,
    SYNC_RELAY: "on",
    ...switches,
  }) as Env;
let sent = 0;
async function post(env: Env, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers = { "content-type": "application/json", "cf-connecting-ip": `198.19.${++sent >> 8}.${sent & 255}` };
  const res = await worker.fetch(
    new Request(`${RELAY_ORIGIN}${path}`, { method: "POST", headers, body: JSON.stringify(body) }),
    env,
    { waitUntil: () => undefined },
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const hashing = { crypto: platform.crypto, utf8Encode: platform.utf8Encode };
async function openLinkBody(env: Env, other = false) {
  const asked = await post(env, "/v1/link/challenge", { kind: "open" });
  expect(asked.status, JSON.stringify(asked.body)).toBe(200);
  const { challenge, work } = asked.body as { challenge: string; work: WorkTerms };
  const secret = randomBytes(32).toString("base64url");
  const nonces = await solveWork(
    hashing,
    linkClientData(challenge, other ? "another secret" : secret),
    work,
    async () => undefined,
  );
  return {
    key: base64url(randomBytes(32)),
    upload_secret: secret,
    attestation: { kind: "open", challenge, work: nonces },
  };
}
async function openSpaceBody(env: Env) {
  const asked = await post(env, "/v1/sync/challenge", { kind: "open" });
  expect(asked.status, JSON.stringify(asked.body)).toBe(200);
  const { challenge, work } = asked.body as { challenge: string; work: WorkTerms };
  const token = newToken();
  return { challenge, token, proof: { kind: "open", work: await openWork(challenge, token, work) } };
}

describe("open PoW gate", () => {
  it("stays off unless validly set, keeps SYNC_OPEN and LINK_OPEN separate, and rejects wrong U or registry abuse", async () => {
    for (const bad of [{}, { SYNC_OPEN: "on", LINK_OPEN: "0" }]) {
      const env = envWith(bad);
      expect((await post(env, "/v1/sync/challenge", { kind: "open" })).status).toBe(403);
      expect((await post(env, "/v1/link/challenge", { kind: "open" })).status).toBe(403);
    }
    const spaces = envWith({ SYNC_OPEN: "12x4" });
    expect((await post(spaces, "/v1/sync/space", await openSpaceBody(spaces))).status).toBe(201);
    expect((await post(spaces, "/v1/link/challenge", { kind: "open" })).status).toBe(403);

    const links = envWith({ LINK_OPEN: "12x4" });
    expect((await post(links, "/v1/link", await openLinkBody(links, true))).status).toBe(403);
    expect(() => checkedRegistry([{ kind: "open", read: () => ({ kind: "off" }) }])).toThrow("bad kind open");
  }, 60_000);

  it("enforces single-use proof (even after delete and under races) and per-UTC-day open link cap", async () => {
    const env = envWith({ LINK_OPEN: "12x4" });
    await db.prepare("UPDATE totals SET open_links_today = 0, open_link_day = 0").run();
    const body = await openLinkBody(env);
    const racing = await Promise.all(Array.from({ length: 5 }, () => post(env, "/v1/link", body)));
    expect(racing.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    const made = racing.find((r) => r.status === 201)!;
    expect(
      (
        await worker.fetch(
          new Request(`${RELAY_ORIGIN}/v1/link`, {
            method: "DELETE",
            headers: { authorization: `Bearer ${made.body.link_id as string}.${body.upload_secret}` },
          }),
          env,
          { waitUntil: () => undefined },
        )
      ).status,
    ).toBe(204);
    expect((await post(env, "/v1/link", body)).status).toBe(409);

    const store = d1Store(db);
    await db.prepare("UPDATE totals SET open_links_today = 0, open_link_day = 0").run();
    const mk = (day: number, open: boolean) =>
      store.createLink(
        { id: base64url(randomBytes(16)), credentialHash: newToken(), now: day * 86_400_000, decks: false },
        { max: 3_000, day, perDay: 300, ...(open ? { openPerDay: 2 } : {}) },
      );
    expect([await mk(30_000, true), await mk(30_000, true), await mk(30_000, true), await mk(30_000, false)]).toEqual([
      "created",
      "created",
      "open_today",
      "created",
    ]);
  }, 60_000);
});
