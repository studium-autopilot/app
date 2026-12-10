/**
 * Kind `android-key` at both places that ask a device whether it is a genuine install, through the production Worker's code on
 * Miniflare's D1 and R2 (`attesters.ts`): its switch `ANDROID_KEY_APP`, unset or malformed, keeps it off at both, malformed with
 * the alert `android_key_invalid`; on, a hardware chain over each gate's client data makes a link and a space, and only while
 * Google's status list was checked within 14 days. The chains come from a test authority (`androidAuthority`), whose root the
 * registry entry pins in place of Google's: no real device can attest over these challenges. A gate's request reads the status
 * row once per isolate, so an attested request costs one D1 read on a cold isolate and none on a warm one.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { linkClientData } from "@studium-autopilot/connector/client";
import { spaceClientData } from "@studium-autopilot/relay";
import { newToken } from "@studium-autopilot/relay/testing";
import { createWorker, type Env, type Sources } from "./app";
import { androidKeyKind, APP_ATTEST } from "./attesters";
import { STATUS_HELD_MS, STATUS_RETRY_MS } from "./attestStatus";
import { androidAuthority, androidChain, type AndroidAuthority } from "../../../packages/connector/src/attest/testing";
import type { D1Database } from "./d1Store";
import { base64url, INVITE, PEPPER, platform, testDatabase } from "./testing";
import { metered } from "./testingAttacks";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";

const NO_SOURCES = { central: { load: async () => ({ kind: "unavailable" }) }, mensa: { plan: async () => ({ kind: "unavailable" }) } } as unknown as Sources;
const APP = "io.github.pdotwalt.studiumautopilot";
const DIGEST = new Uint8Array(32).fill(0x5a);
const SWITCH = `${APP}:${Buffer.from(DIGEST).toString("hex")}`;
const DAY_MS = 86_400_000;
/** 120 serials none of the test's chains carries: a list the cron would have kept. */
const SERIALS = Array.from({ length: 120 }, (_, i) => `f00d${i.toString(16)}`).join("\n");

let ca: AndroidAuthority;
let worker: ReturnType<typeof createWorker>;
let db: D1Database;
let disposeDb: () => Promise<void>;
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  ca = await androidAuthority(Date.now());
  worker = createWorker(() => NO_SOURCES, undefined, { attestationKinds: [APP_ATTEST, androidKeyKind(new Set([ca.rootPin]))] });
  ({ db, dispose: disposeDb } = await testDatabase());
  relay = await relayStorage();
});
afterAll(async () => {
  await disposeDb();
  await relay.mf.dispose();
});

/** The status row as the cron leaves it: checked `age` ago. */
async function listCheckedAgo(age: number | null): Promise<void> {
  await db.prepare("DELETE FROM attest_status").run();
  if (age !== null) await db.prepare("INSERT INTO attest_status (id, serials, last_modified, fetched_at) VALUES (1, ?1, NULL, ?2)").bind(SERIALS, Date.now() - age).run();
}

/** A fresh environment, so a cold isolate: its own reading of the switches and its own read of the status row. */
const envWith = (switches: Partial<Env>, database: D1Database = db): Env =>
  ({ DB: database, RELAY: relay.db, SYNC: relay.r2, PEPPER: base64url(PEPPER), INVITE, SYNC_RELAY: "on", ...switches }) as Env;
const on = (database?: D1Database) => envWith({ ANDROID_KEY_APP: SWITCH }, database);

let sent = 0;
async function post(env: Env, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers = { "content-type": "application/json", "cf-connecting-ip": `198.19.${++sent >> 8}.${sent & 255}` };
  const answer = await worker.fetch(new Request(`${RELAY_ORIGIN}${path}`, { method: "POST", headers, body: JSON.stringify(body) }), env, { waitUntil: () => undefined });
  return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
}

const challengeOf = async (env: Env, path: string) => {
  const answer = await post(env, path, { kind: "android-key" });
  expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  return answer.body.challenge as string;
};
const chainOver = async (clientData: string) =>
  androidChain(ca, { challenge: await platform.crypto.sha256(platform.utf8Encode(clientData)), packageName: APP, digest: DIGEST, now: Date.now() });

async function linkBody(challenge: string) {
  const secret = randomBytes(32).toString("base64url");
  return { key: base64url(randomBytes(32)), upload_secret: secret, attestation: { kind: "android-key", challenge, chain: await chainOver(linkClientData(challenge, secret)) } };
}
async function spaceBody(challenge: string) {
  const token = newToken();
  return { challenge, token, proof: { kind: "android-key", chain: await chainOver(await spaceClientData(platform, challenge, token)) } };
}

/** Workers Logs' alert lines while `work` runs. */
async function alertsOf(work: () => Promise<unknown>): Promise<unknown[]> {
  const lines: Record<string, unknown>[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => void lines.push(JSON.parse(String(line)) as Record<string, unknown>));
  try {
    await work();
  } finally {
    spy.mockRestore();
  }
  return lines.filter((line) => "alert" in line);
}

/** What both gates answer a challenge for `android-key`. */
const challenges = async (env: Env) => [(await post(env, "/v1/link/challenge", { kind: "android-key" })).body, (await post(env, "/v1/sync/challenge", { kind: "android-key" })).body];
const OFF = [{ error: "android_key_off" }, { error: "gate_off" }];

describe("android-key's switch", () => {
  it("unset, the kind is off at both gates, and App Attest's and the invite's answers are as before", async () => {
    await listCheckedAgo(0);
    const env = envWith({});
    expect(await challenges(env)).toEqual(OFF);
    expect(await post(env, "/v1/link/challenge", {})).toEqual({ status: 403, body: { error: "app_attest_off" } });
    expect((await post(env, "/v1/sync/challenge", { kind: "invite" })).status).toBe(200);
  });

  it.each([
    ["no digest", APP],
    ["a short digest", `${APP}:abcd`],
    ["no package", `:${Buffer.from(DIGEST).toString("hex")}`],
    ["a package without a dot", `studiumautopilot:${Buffer.from(DIGEST).toString("hex")}`],
    ["a trailing comma", `${SWITCH},`],
    ["a line break", `${SWITCH}\n`],
    ["five digests", `${APP}:${Array(5).fill(Buffer.from(DIGEST).toString("hex")).join(",")}`],
  ])("malformed (%s), the kind is off at both gates and the isolate says so once", async (_, value) => {
    await listCheckedAgo(0);
    const env = envWith({ ANDROID_KEY_APP: value });
    const alerts = await alertsOf(async () => {
      expect(await challenges(env)).toEqual(OFF);
      expect(await challenges(env)).toEqual(OFF);
    });
    expect(alerts).toEqual([{ alert: "android_key_invalid" }]);
  });

  it("takes Play Console's digest form and a second digest", async () => {
    await listCheckedAgo(0);
    const pairs = Array.from(DIGEST, (byte) => byte.toString(16).toUpperCase().padStart(2, "0")).join(":");
    for (const value of [`${APP}:${pairs}`, `${APP}:${"00".repeat(32)},${Buffer.from(DIGEST).toString("hex")}`]) {
      const env = envWith({ ANDROID_KEY_APP: value });
      expect((await post(env, "/v1/link", await linkBody(await challengeOf(env, "/v1/link/challenge")))).status).toBe(201);
    }
  });
});

describe("android-key on, with a fresh status list", () => {
  it("makes a link and a space with a chain over each gate's client data, and not with one over the other's", async () => {
    await listCheckedAgo(DAY_MS);
    const env = on();
    const linkChallenge = await challengeOf(env, "/v1/link/challenge");
    const made = await post(env, "/v1/link", await linkBody(linkChallenge));
    expect([made.status, made.body.link_id]).toEqual([201, linkChallenge.split(".")[0]]);
    const spaceChallenge = await challengeOf(env, "/v1/sync/challenge");
    const space = await post(env, "/v1/sync/space", await spaceBody(spaceChallenge));
    expect([space.status, space.body.space]).toEqual([201, spaceChallenge.split(".")[0]]);

    // A chain made for a link doesn't create a space, nor one for a space a link: each gate binds its own client data.
    const other = await challengeOf(env, "/v1/sync/challenge");
    const forLink = await linkBody(other);
    expect(await post(env, "/v1/sync/space", { challenge: other, token: newToken(), proof: forLink.attestation })).toEqual({ status: 403, body: { error: "proof_refused" } });
    const otherLink = await challengeOf(env, "/v1/link/challenge");
    const alerts = await alertsOf(async () => {
      const { proof } = await spaceBody(otherLink);
      expect(await post(env, "/v1/link", { ...(await linkBody(otherLink)), attestation: { ...proof, challenge: otherLink } })).toEqual({ status: 403, body: { error: "device_not_verified" } });
    });
    expect(alerts).toEqual([{ alert: "attest_refused", reason: "challenge", kind: "android-key" }]);
  });

  it("reads the status row once per isolate: on a cold one's first gate request, never on a warm one, never off a gate", async () => {
    await listCheckedAgo(0);
    const meter = metered(db);
    const reads = () => [...meter.statements.entries()].filter(([sql]) => sql.includes("FROM attest_status")).reduce((sum, [, count]) => sum + count.runs, 0);
    const env = on(meter.db);
    // A request that asks no gate reads nothing, even on a cold isolate with the kind on.
    await worker.fetch(new Request(`${RELAY_ORIGIN}/v1/link/challenge`, { method: "GET" }), env);
    expect(reads()).toBe(0);
    const linkChallenge = await challengeOf(env, "/v1/link/challenge");
    expect(reads()).toBe(1);
    expect((await post(env, "/v1/link", await linkBody(linkChallenge))).status).toBe(201);
    expect((await post(env, "/v1/sync/space", await spaceBody(await challengeOf(env, "/v1/sync/challenge")))).status).toBe(201);
    expect(reads()).toBe(1);
    // An attested request on a cold isolate: its one read, the status row, for the gate and the revocation check together.
    const cold = on(meter.db);
    expect((await post(cold, "/v1/link", await linkBody(await challengeOf(env, "/v1/link/challenge")))).status).toBe(201);
    expect(reads()).toBe(2);
    // With the kind off, a gate's request reads nothing.
    await challenges(envWith({}, meter.db));
    expect(reads()).toBe(2);
    // An hour on, the isolate reads it again.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + STATUS_HELD_MS });
    try {
      await challengeOf(env, "/v1/link/challenge");
    } finally {
      vi.useRealTimers();
    }
    expect(reads()).toBe(3);
  });

  it("is off at both gates once the list's last successful check is over 14 days old, or there never was one", async () => {
    await listCheckedAgo(13 * DAY_MS);
    const fresh = on();
    const issued = { link: await challengeOf(fresh, "/v1/link/challenge"), space: await challengeOf(fresh, "/v1/sync/challenge") };
    for (const age of [14 * DAY_MS + 60_000, null]) {
      await listCheckedAgo(age);
      const stale = on();
      expect(await challenges(stale)).toEqual(OFF);
      expect(await post(stale, "/v1/link", await linkBody(issued.link))).toEqual({ status: 403, body: { error: "android_key_off" } });
      expect(await post(stale, "/v1/sync/space", await spaceBody(issued.space))).toEqual({ status: 403, body: { error: "gate_off" } });
    }
    // The isolate that saw it fresh keeps that reading for its hour, as it keeps the list.
    expect((await post(fresh, "/v1/link", await linkBody(issued.link))).status).toBe(201);
  });

  it("is on again within minutes of the cron's next success: an isolate reads a missing or stale list again after 5", async () => {
    await listCheckedAgo(null);
    const env = on();
    expect(await challenges(env)).toEqual(OFF);
    await listCheckedAgo(0);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + STATUS_RETRY_MS - 1_000 });
    try {
      expect(await challenges(env)).toEqual(OFF);
      vi.setSystemTime(Date.now() + 2_000);
      expect((await challenges(env)).map((body) => typeof body.challenge)).toEqual(["string", "string"]);
    } finally {
      vi.useRealTimers();
    }
  });
});
