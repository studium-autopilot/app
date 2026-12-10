/**
 * The device's half of `android-key` against the production Worker's code (`androidKeyGate.test.ts` holds the server's rules): the
 * app's link client and the relay client's space creation, each with the gate the app uses (`androidKeyCreation`) over a chain a
 * stand-in keystore makes from the hash it is given, as the native module does. Both are accepted; the same with the hash one
 * byte off is refused at both. The chains come from a test authority whose root the registry pins in place of Google's.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLinkClient, linkClientData, type AppHttp } from "@studium-autopilot/connector/client";
import { androidKeyCreation, createSpace, type ClientDeps, type KeyAttestation } from "@studium-autopilot/relay";
import { createWorker, type Env, type Sources } from "./app";
import { androidKeyKind, APP_ATTEST } from "./attesters";
import { androidAuthority, androidChain, type AndroidAuthority } from "../../../packages/connector/src/attest/testing";
import type { D1Database } from "./d1Store";
import { base64url, PEPPER, platform, testDatabase } from "./testing";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";

const NO_SOURCES = { central: { load: async () => ({ kind: "unavailable" }) }, mensa: { plan: async () => ({ kind: "unavailable" }) } } as unknown as Sources;
const APP = "io.github.pdotwalt.studiumautopilot";
const DIGEST = new Uint8Array(32).fill(0x5a);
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
  await db.prepare("INSERT INTO attest_status (id, serials, last_modified, fetched_at) VALUES (1, ?1, NULL, ?2)").bind(SERIALS, Date.now()).run();
});
afterAll(async () => {
  await disposeDb();
  await relay.mf.dispose();
});

const env = () =>
  ({ DB: db, RELAY: relay.db, SYNC: relay.r2, PEPPER: base64url(PEPPER), SYNC_RELAY: "on", ANDROID_KEY_APP: `${APP}:${Buffer.from(DIGEST).toString("hex")}` }) as unknown as Env;

let sent = 0;
async function fetchWorker(path: string, init: RequestInit) {
  const headers = { ...(init.headers as Record<string, string>), "cf-connecting-ip": `198.18.${++sent >> 8}.${sent & 255}` };
  return worker.fetch(new Request(`${RELAY_ORIGIN}${path}`, { ...init, headers }), env(), { waitUntil: () => undefined });
}

/** The native module's answer: a chain over the hash it was given, or over that hash with byte `flip` changed. */
const keystore = (flip?: number) => async (hash: Uint8Array): Promise<KeyAttestation> => {
  const challenge = hash.slice();
  if (flip !== undefined) challenge[flip]! ^= 1;
  return { kind: "ok", chain: await androidChain(ca, { challenge, packageName: APP, digest: DIGEST, now: Date.now() }) };
};

const http: AppHttp = async ({ method, url, headers, body }) => {
  const answer = await fetchWorker(url.slice(RELAY_ORIGIN.length), { method, headers, ...(body !== undefined ? { body: body as BodyInit } : {}) });
  return { status: answer.status, body: await answer.text(), retryAfter: null };
};

const relayDevice: ClientDeps = {
  platform,
  async http(request) {
    const answer = await fetchWorker(`/v1/sync/${request.path}`, { method: request.method, headers: request.headers, ...(request.body !== undefined ? { body: request.body as BodyInit } : {}) });
    return { status: answer.status, header: (name) => answer.headers.get(name), body: new Uint8Array(await answer.arrayBuffer()) };
  },
};

async function link(flip?: number) {
  const client = createLinkClient(RELAY_ORIGIN, http);
  const gate = androidKeyCreation(platform, keystore(flip));
  const challenge = await client.challenge(gate.kind);
  if (challenge.kind !== "ok") throw new Error(JSON.stringify(challenge));
  const secret = randomBytes(32).toString("base64url");
  const proved = await gate.prove(linkClientData(challenge.value.challenge, secret), challenge.value.terms);
  if (proved.kind !== "proof") throw new Error(proved.reason);
  return client.link({ key: new Uint8Array(randomBytes(32)), secret, proof: { challenge: challenge.value.challenge, proof: proved.proof } });
}

describe("the app's android-key client against the Worker", () => {
  it("links with the chain over the link's client data, and not with the hash a byte off", async () => {
    expect((await link()).kind).toBe("ok");
    expect(await link(0)).toEqual({ kind: "refused", status: 403, error: "device_not_verified", retryAfter: null });
    expect(await link(31)).toEqual({ kind: "refused", status: 403, error: "device_not_verified", retryAfter: null });
  });

  it("creates a space with the chain over the space's client data, and not with the hash a byte off", async () => {
    expect(await createSpace(relayDevice, androidKeyCreation(platform, keystore()))).toMatchObject({ kind: "created" });
    const refused = await createSpace(relayDevice, androidKeyCreation(platform, keystore(5)));
    expect(refused).toMatchObject({ kind: "failed", reason: "proof" });
    expect(refused.kind === "failed" && new TextDecoder().decode(refused.answer?.body)).toBe('{"error":"proof_refused"}');
  });
});
