/** Core android-key gate invariants: off when unset/malformed/stale (>14d), and binds link vs space client data separately. */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { linkClientData } from "@studium-autopilot/connector/client";
import { spaceClientData } from "@studium-autopilot/relay";
import { inviteSpace, newSealedLabel, newToken } from "@studium-autopilot/relay/testing";
import { androidAuthority, androidChain, type AndroidAuthority } from "../../../packages/connector/src/attest/testing";
import { joinClientData } from "../../../packages/relay/src/creation";
import { createWorker, type Env, type Sources } from "./app";
import { androidKeyKind, APP_ATTEST } from "./attesters";
import type { D1Database } from "./d1Store";
import { base64url, INVITE, PEPPER, platform, testDatabase } from "./testing";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";

const NO_SOURCES = {
  central: { load: async () => ({ kind: "unavailable" }) },
  mensa: { plan: async () => ({ kind: "unavailable" }) },
} as unknown as Sources;
const APP = "io.github.pdotwalt.studiumautopilot";
const DIGEST = new Uint8Array(32).fill(0x5a);
const SWITCH = `${APP}:${Buffer.from(DIGEST).toString("hex")}`;
const DAY_MS = 86_400_000;
const SERIALS = Array.from({ length: 120 }, (_, i) => `f00d${i.toString(16)}`).join("\n");

let ca: AndroidAuthority;
let worker: ReturnType<typeof createWorker>;
let db: D1Database;
let disposeDb: () => Promise<void>;
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  ca = await androidAuthority(Date.now());
  worker = createWorker(() => NO_SOURCES, undefined, {
    attestationKinds: [APP_ATTEST, androidKeyKind(new Set([ca.rootPin]))],
  });
  ({ db, dispose: disposeDb } = await testDatabase());
  relay = await relayStorage();
});
afterAll(async () => {
  await disposeDb();
  await relay.mf.dispose();
});

async function listCheckedAgo(age: number | null) {
  await db.prepare("DELETE FROM attest_status").run();
  if (age !== null)
    await db
      .prepare("INSERT INTO attest_status (id, serials, last_modified, fetched_at) VALUES (1, ?1, NULL, ?2)")
      .bind(SERIALS, Date.now() - age)
      .run();
}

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
  const answer = await worker.fetch(
    new Request(`${RELAY_ORIGIN}${path}`, { method: "POST", headers, body: JSON.stringify(body) }),
    env,
    { waitUntil: () => undefined },
  );
  return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
}
const challengeOf = async (env: Env, path: string) => {
  const res = await post(env, path, { kind: "android-key" });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.challenge as string;
};
const chainOver = async (data: string) =>
  androidChain(ca, {
    challenge: await platform.crypto.sha256(platform.utf8Encode(data)),
    packageName: APP,
    digest: DIGEST,
    now: Date.now(),
  });
const linkBody = async (challenge: string) => {
  const secret = randomBytes(32).toString("base64url");
  return {
    key: base64url(randomBytes(32)),
    upload_secret: secret,
    attestation: { kind: "android-key", challenge, chain: await chainOver(linkClientData(challenge, secret)) },
  };
};
const spaceBody = async (challenge: string) => {
  const token = newToken();
  return {
    challenge,
    token,
    proof: { kind: "android-key", chain: await chainOver(await spaceClientData(platform, challenge, token)) },
  };
};
const OFF = [{ error: "android_key_off" }, { error: "gate_off" }];
const challenges = async (env: Env) => [
  (await post(env, "/v1/link/challenge", { kind: "android-key" })).body,
  (await post(env, "/v1/sync/challenge", { kind: "android-key" })).body,
];

describe("android-key gate", () => {
  it("stays off when unset, malformed, or when the status list is missing/stale (>14d)", async () => {
    await listCheckedAgo(0);
    expect(await challenges(envWith({}))).toEqual(OFF);
    expect(await challenges(envWith({ ANDROID_KEY_APP: `${APP}:abcd` }))).toEqual(OFF);
    for (const age of [14 * DAY_MS + 60_000, null]) {
      await listCheckedAgo(age);
      expect(await challenges(envWith({ ANDROID_KEY_APP: SWITCH }))).toEqual(OFF);
    }
  });

  it("creates links and spaces over their own client data and rejects cross-gate proofs", async () => {
    await listCheckedAgo(DAY_MS);
    const env = envWith({ ANDROID_KEY_APP: SWITCH });
    const lc = await challengeOf(env, "/v1/link/challenge");
    expect((await post(env, "/v1/link", await linkBody(lc))).status).toBe(201);
    const sc = await challengeOf(env, "/v1/sync/challenge");
    expect((await post(env, "/v1/sync/space", await spaceBody(sc))).status).toBe(201);

    const otherSc = await challengeOf(env, "/v1/sync/challenge");
    const forLink = await linkBody(otherSc);
    expect(
      await post(env, "/v1/sync/space", { challenge: otherSc, token: newToken(), proof: forLink.attestation }),
    ).toEqual({ status: 403, body: { error: "proof_refused" } });
    const otherLc = await challengeOf(env, "/v1/link/challenge");
    const { proof } = await spaceBody(otherLc);
    expect(
      await post(env, "/v1/link", { ...(await linkBody(otherLc)), attestation: { ...proof, challenge: otherLc } }),
    ).toEqual({ status: 403, body: { error: "device_not_verified" } });
  });

  it("lifts an open space by a join that is the first request its isolate sees", async () => {
    await listCheckedAgo(DAY_MS);
    const env = envWith({ ANDROID_KEY_APP: SWITCH });
    const { space, authorization } = await inviteSpace(
      (url, init) => worker.fetch(new Request(url, init), env, { waitUntil: () => undefined }),
      RELAY_ORIGIN,
      INVITE,
    );
    await relay.db.prepare("UPDATE relay_space SET class = 'open' WHERE id = ?1").bind(space).run();
    const lookup = newToken();
    const issued = await worker.fetch(
      new Request(`${RELAY_ORIGIN}/v1/sync/join`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization },
        body: JSON.stringify({ lookup, blob: newSealedLabel() }),
      }),
      env,
      { waitUntil: () => undefined },
    );
    expect(issued.status).toBe(201);
    const challenge = await challengeOf(env, "/v1/sync/challenge");
    const token = newToken();
    const chain = await chainOver(await joinClientData(platform, challenge, token));
    // An environment of its own is a new isolate's: it hasn't read the status list yet.
    const claimed = await post(envWith({ ANDROID_KEY_APP: SWITCH }), "/v1/sync/join/claim", {
      lookup,
      token,
      attestation: { challenge, proof: { kind: "android-key", chain } },
    });
    expect(claimed.status).toBe(201);
    const row = await relay.db.prepare("SELECT class FROM relay_space WHERE id = ?1").bind(space).all();
    expect(row.results).toEqual([{ class: "attested" }]);
  });
});
