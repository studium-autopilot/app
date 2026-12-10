/**
 * One registry of attestation kinds for both places that ask a device whether it is a genuine install (`attesters.ts`): linking an
 * assistant (`POST /v1/link/challenge`, `POST /v1/link`) and creating a sync space (`POST /v1/sync/challenge`, `/v1/sync/space`),
 * through the production Worker's code (`createWorker`) on Miniflare's D1 and R2. A kind only this test knows is one registry
 * entry, nothing in either gate: switched on it gets a challenge and makes a link and a space; switched off both refuse it. A
 * link's attestation without a kind is App Attest, as the apps already out send it.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { linkClientData } from "@studium-autopilot/connector/client";
import { UNREADABLE, type Attester } from "@studium-autopilot/connector";
import { spaceClientData } from "@studium-autopilot/relay";
import { newToken } from "@studium-autopilot/relay/testing";
import { ATTESTATION_KINDS, createWorker, type Env, type Sources } from "./app";
import { APP_ATTEST, type AttestationKind } from "./attesters";
import { attestation, authority } from "../../../packages/connector/src/attest/testing";
import type { D1Database } from "./d1Store";
import { base64url, INVITE, PEPPER, platform, testDatabase } from "./testing";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";

const NO_SOURCES = { central: { load: async () => ({ kind: "unavailable" }) }, mensa: { plan: async () => ({ kind: "unavailable" }) } } as unknown as Sources;
const APP = "ABCDE12345.io.github.pdotwalt.studiumautopilot";

const digestOf = async (clientData: string) => base64url(await platform.crypto.sha256(platform.utf8Encode(clientData)));

/** Kind `fake-key`: the proof is `{digest}`, SHA-256 of the client data the gate supplies; its switch is `FAKE_KEY=on`. */
const fakeAttester: Attester = {
  kind: "fake-key",
  async verify(proof, clientData) {
    if (typeof proof.digest !== "string") return { ok: false, reason: UNREADABLE };
    return proof.digest === (await digestOf(clientData)) ? { ok: true } : { ok: false, reason: "digest" };
  },
};
type FakeEnv = Env & { FAKE_KEY?: string };
const FAKE_KEY: AttestationKind<Env> = {
  kind: "fake-key",
  read: (env: FakeEnv) => (env.FAKE_KEY === "on" ? { kind: "on", attester: fakeAttester } : { kind: "off" }),
};

const worker = createWorker(() => NO_SOURCES, undefined, { attestationKinds: [...ATTESTATION_KINDS, FAKE_KEY] });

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

/** A fresh environment (so a fresh reading of the switches), the relay on. */
const envWith = (switches: Partial<FakeEnv>): FakeEnv =>
  ({ DB: db, RELAY: relay.db, SYNC: relay.r2, PEPPER: base64url(PEPPER), INVITE, SYNC_RELAY: "on", ...switches }) as FakeEnv;

let sent = 0;
async function post(env: FakeEnv, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers = { "content-type": "application/json", "cf-connecting-ip": `198.18.${++sent >> 8}.${sent & 255}` };
  const answer = await worker.fetch(new Request(`${RELAY_ORIGIN}${path}`, { method: "POST", headers, body: JSON.stringify(body) }), env, { waitUntil: () => undefined });
  return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
}

const challengeOf = async (env: FakeEnv, path: string, body: unknown) => {
  const answer = await post(env, path, body);
  expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  return answer.body.challenge as string;
};

/** What a device sends to link: K, U and the proof over `linkClientData(challenge, U)`. */
async function linkBody(attestation: Record<string, unknown> & { challenge: string }, attest = true) {
  const secret = randomBytes(32).toString("base64url");
  const digest = await digestOf(linkClientData(attestation.challenge, attest ? secret : "another secret"));
  return { key: base64url(randomBytes(32)), upload_secret: secret, attestation: { digest, ...attestation } };
}

/** What a device sends to create a space: the challenge, T and the proof over `spaceClientData(challenge, T)`. */
async function spaceBody(challenge: string, kind = "fake-key") {
  const token = newToken();
  return { challenge, token, proof: { kind, digest: await digestOf(await spaceClientData(platform, challenge, token)) } };
}

/** Workers Logs' lines while `work` runs. */
async function logsOf<T>(work: () => Promise<T>): Promise<{ result: T; lines: Record<string, unknown>[] }> {
  const lines: Record<string, unknown>[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => void lines.push(JSON.parse(String(line)) as Record<string, unknown>));
  try {
    return { result: await work(), lines };
  } finally {
    spy.mockRestore();
  }
}

describe("a kind that is only a registry entry", () => {
  const on = () => envWith({ FAKE_KEY: "on" });

  it("gets a link challenge and makes a link, bound to the challenge and U", async () => {
    const env = on();
    const challenge = await challengeOf(env, "/v1/link/challenge", { kind: "fake-key" });
    const made = await post(env, "/v1/link", await linkBody({ kind: "fake-key", challenge }));
    expect([made.status, made.body.link_id]).toEqual([201, challenge.split(".")[0]]);
    expect(await post(env, "/v1/link", await linkBody({ kind: "fake-key", challenge }))).toEqual({ status: 409, body: { error: "challenge_used" } });

    const other = await challengeOf(env, "/v1/link/challenge", { kind: "fake-key" });
    const { result, lines } = await logsOf(async () => post(env, "/v1/link", await linkBody({ kind: "fake-key", challenge: other }, false)));
    expect(result).toEqual({ status: 403, body: { error: "device_not_verified" } });
    expect(lines.filter((line) => "alert" in line)).toEqual([{ alert: "attest_refused", reason: "digest", kind: "fake-key" }]);
    expect(await post(env, "/v1/link", { ...(await linkBody({ kind: "fake-key", challenge: other })), attestation: { kind: "fake-key", challenge: other } })).toEqual({
      status: 400,
      body: { error: "invalid_request" },
    });
  });

  it("gets a space challenge and creates a space, bound to the challenge and T", async () => {
    const env = on();
    const challenge = await challengeOf(env, "/v1/sync/challenge", { kind: "fake-key" });
    const body = await spaceBody(challenge);
    const made = await post(env, "/v1/sync/space", body);
    expect([made.status, made.body.space]).toEqual([201, challenge.split(".")[0]]);
    expect(await post(env, "/v1/sync/space", body)).toEqual({ status: 409, body: { error: "challenge_used" } });
    const other = await challengeOf(env, "/v1/sync/challenge", { kind: "fake-key" });
    const { result, lines } = await logsOf(async () => post(env, "/v1/sync/space", { ...(await spaceBody(other)), token: newToken() }));
    expect(result).toEqual({ status: 403, body: { error: "proof_refused" } });
    expect(lines.filter((line) => line.relay === "space_refused")).toEqual([{ relay: "space_refused", gate: "fake-key", reason: "digest" }]);
  });

  it("is refused by both while its switch is off, as App Attest is while its own is", async () => {
    const issued = { link: await challengeOf(on(), "/v1/link/challenge", { kind: "fake-key" }), space: await challengeOf(on(), "/v1/sync/challenge", { kind: "fake-key" }) };
    for (const off of [envWith({}), envWith({ FAKE_KEY: "yes" })]) {
      expect(await post(off, "/v1/link/challenge", { kind: "fake-key" })).toEqual({ status: 403, body: { error: "fake_key_off" } });
      expect(await post(off, "/v1/link", await linkBody({ kind: "fake-key", challenge: issued.link }))).toEqual({ status: 403, body: { error: "fake_key_off" } });
      expect(await post(off, "/v1/sync/challenge", { kind: "fake-key" })).toEqual({ status: 403, body: { error: "gate_off" } });
      expect(await post(off, "/v1/sync/space", await spaceBody(issued.space))).toEqual({ status: 403, body: { error: "gate_off" } });
      expect(await post(off, "/v1/link/challenge", {})).toEqual({ status: 403, body: { error: "app_attest_off" } });
      expect(await post(off, "/v1/sync/challenge", { kind: "app-attest" })).toEqual({ status: 403, body: { error: "gate_off" } });
    }
  });

  it("isn't asked for a proof of another kind, nor for a kind that is malformed", async () => {
    const env = envWith({ FAKE_KEY: "on", APP_ATTEST_APP_ID: APP });
    const space = await challengeOf(env, "/v1/sync/challenge", { kind: "app-attest" });
    expect(await post(env, "/v1/sync/space", await spaceBody(space))).toEqual({ status: 403, body: { error: "gate_off" } });
    for (const kind of [7, "Fake-Key", "fake_key", ""]) {
      expect(await post(env, "/v1/link/challenge", { kind })).toEqual({ status: 400, body: { error: "invalid_request" } });
      expect(await post(env, "/v1/sync/challenge", { kind })).toEqual({ status: 400, body: { error: "invalid_request" } });
    }
  });
});

describe("the registry", () => {
  it("refuses a kind named twice, one named as the relay's invite gate, and a malformed one, when the Worker is built", () => {
    const named = (kind: string): AttestationKind<Env> => ({ ...FAKE_KEY, kind });
    for (const kinds of [[...ATTESTATION_KINDS, FAKE_KEY, FAKE_KEY], [APP_ATTEST, named("app-attest")], [named("invite")], [named("Fake_Key")]]) {
      expect(() => createWorker(() => NO_SOURCES, undefined, { attestationKinds: kinds })).toThrow(/attestation registry/);
    }
    expect(() => createWorker(() => NO_SOURCES, undefined, { attestationKinds: [...ATTESTATION_KINDS, FAKE_KEY] })).not.toThrow();
  });
});

describe("a link's attestation without a kind", () => {
  it("is App Attest, whatever else is on: its challenge, its switch and its verifier", async () => {
    expect(await post(envWith({ FAKE_KEY: "on" }), "/v1/link/challenge", {})).toEqual({ status: 403, body: { error: "app_attest_off" } });
    const env = envWith({ FAKE_KEY: "on", APP_ATTEST_APP_ID: APP });
    const challenge = await challengeOf(env, "/v1/link/challenge", {});
    // A fake-key proof sent without its kind is read as App Attest's, which it isn't.
    expect(await post(env, "/v1/link", await linkBody({ challenge }))).toEqual({ status: 400, body: { error: "invalid_request" } });
    // An App Attest attestation from an authority other than Apple's is App Attest's refusal, with its alert as before kinds.
    const ca = await authority(Date.now());
    const secret = randomBytes(32).toString("base64url");
    const made = await attestation(ca, { appId: APP, clientDataHash: await platform.crypto.sha256(platform.utf8Encode(linkClientData(challenge, secret))), now: Date.now() });
    const standard = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
    const body = { key: base64url(randomBytes(32)), upload_secret: secret, attestation: { challenge, key_id: standard(made.keyId), object: standard(made.object) } };
    const { result, lines } = await logsOf(() => post(env, "/v1/link", body));
    expect(result).toEqual({ status: 403, body: { error: "device_not_verified" } });
    expect(lines.filter((line) => "alert" in line)).toEqual([{ alert: "attest_refused", reason: "chain" }]);
  });
});
