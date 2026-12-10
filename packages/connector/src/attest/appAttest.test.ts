import { describe, expect, it } from "vitest";
import { fromBase64 } from "../bytes";
import { nodePlatform } from "../testing";
import { verifyAttestation, type AppAttestConfig } from "./appAttest";
import { APPLE_APP_ATTEST_ROOT } from "./appleRoot";
import { pemToDer } from "./certificate";
import guideText from "./fixtures/apple-guide.json?raw";
import { attestation, authority, cbor, certificate, DAY } from "./testing";

const platform = nodePlatform();
const guide = JSON.parse(guideText) as { object: string; keyId: string; appId: string; clientData: string; sha256: string };
const utf8 = (text: string) => new TextEncoder().encode(text);
const NOW = Date.UTC(2026, 10, 23, 12);
const APP = "ABCDE12345.io.github.pdotwalt.studiumautopilot";
const HASH = new Uint8Array(32).fill(7);
const ca = await authority(NOW);
const config: AppAttestConfig = { appId: APP, development: false, root: ca.root };

const check = (made: { object: Uint8Array; keyId: Uint8Array }, overrides: Partial<{ config: AppAttestConfig; now: number; clientDataHash: Uint8Array; keyId: Uint8Array }> = {}) =>
  verifyAttestation(platform, overrides.config ?? config, {
    object: made.object,
    keyId: overrides.keyId ?? made.keyId,
    clientDataHash: overrides.clientDataHash ?? HASH,
    now: overrides.now ?? NOW,
  });

describe("Apple's own sample (attestation object validation guide)", () => {
  const object = fromBase64(guide.object) as Uint8Array;
  const input = (now: number, appId = guide.appId) =>
    verifyAttestation(platform, { appId, development: false, root: pemToDer(APPLE_APP_ATTEST_ROOT) }, {
      object,
      keyId: fromBase64(guide.keyId) as Uint8Array,
      clientDataHash: utf8(guide.clientData),
      now,
    });

  it("is the guide's bytes", async () => {
    const digest = await platform.crypto.sha256(object);
    expect(Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("")).toBe(guide.sha256);
  });

  it("verifies against Apple's real root while its credential certificate is valid", async () => {
    expect(await input(Date.parse("2026-04-21T18:13:12Z"))).toEqual({ ok: true, environment: "production" });
  });

  it("is refused after its credential certificate expired, for another app and with another challenge", async () => {
    expect(await input(Date.parse("2026-04-24T00:00:00Z"))).toEqual({ ok: false, reason: "expired" });
    expect(await input(Date.parse("2026-04-21T18:13:12Z"), "1234567890.io.github.pdotwalt.studiumautopilot")).toEqual({ ok: false, reason: "app" });
    const other = await verifyAttestation(platform, { appId: guide.appId, development: false, root: pemToDer(APPLE_APP_ATTEST_ROOT) }, {
      object,
      keyId: fromBase64(guide.keyId) as Uint8Array,
      clientDataHash: utf8("another_challenge"),
      now: Date.parse("2026-04-21T18:13:12Z"),
    });
    expect(other).toEqual({ ok: false, reason: "nonce" });
  });

  it("does not chain to a root of someone else's", async () => {
    const result = await verifyAttestation(platform, { appId: guide.appId, development: false, root: ca.root }, {
      object,
      keyId: fromBase64(guide.keyId) as Uint8Array,
      clientDataHash: utf8(guide.clientData),
      now: Date.parse("2026-04-21T18:13:12Z"),
    });
    expect(result).toEqual({ ok: false, reason: "chain" });
  });
});

describe("verifyAttestation", () => {
  it("accepts a production key of this app over this request's client data", async () => {
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW }))).toEqual({ ok: true, environment: "production" });
  });

  it("refuses the client data of another request (the nonce binds it)", async () => {
    const made = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW });
    expect(await check(made, { clientDataHash: new Uint8Array(32).fill(8) })).toEqual({ ok: false, reason: "nonce" });
    const wrongNonce = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, nonce: (right) => right.map((byte) => byte ^ 1) });
    expect(await check(wrongNonce)).toEqual({ ok: false, reason: "nonce" });
  });

  it("refuses a key id that isn't the certified key's, and a credential id that isn't the key id", async () => {
    const made = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW });
    expect(await check(made, { keyId: new Uint8Array(32) })).toEqual({ ok: false, reason: "key" });
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, credentialId: new Uint8Array(32).fill(1) }))).toEqual({ ok: false, reason: "key" });
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, leafCurve: "P-384" }))).toEqual({ ok: false, reason: "key" });
  });

  it("refuses a certified key that isn't the key id, even where authData's credential id is the key id", async () => {
    // The credential id check alone would pass this: only the hash of the certificate's key catches it.
    const named = new Uint8Array(32).fill(9);
    const made = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, credentialId: named });
    expect(await check(made, { keyId: named })).toEqual({ ok: false, reason: "key" });
  });

  it("refuses another app, a used key and an unknown or development AAGUID (unless development is on)", async () => {
    expect(await check(await attestation(ca, { appId: "ABCDE12345.com.example.other", clientDataHash: HASH, now: NOW }))).toEqual({ ok: false, reason: "app" });
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, counter: 1 }))).toEqual({ ok: false, reason: "counter" });
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, aaguid: "somethingelse..." }))).toEqual({ ok: false, reason: "environment" });
    const development = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, aaguid: "appattestdevelop" });
    expect(await check(development)).toEqual({ ok: false, reason: "environment" });
    expect(await check(development, { config: { ...config, development: true } })).toEqual({ ok: true, environment: "development" });
  });

  it("refuses a chain that doesn't end at the pinned root, or isn't valid now", async () => {
    const elsewhere = await authority(NOW);
    expect(await check(await attestation(elsewhere, { appId: APP, clientDataHash: HASH, now: NOW }))).toEqual({ ok: false, reason: "chain" });
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, leafSigner: elsewhere.intermediateKey }))).toEqual({ ok: false, reason: "chain" });
    // The intermediate swapped for one the attacker made under their own root, with the right names.
    const forged = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, x5c: ([leaf]) => [leaf as Uint8Array, elsewhere.intermediate] });
    expect(await check(forged)).toEqual({ ok: false, reason: "chain" });
    const made = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW });
    expect(await check(made, { now: NOW + 3 * DAY })).toEqual({ ok: false, reason: "expired" });
    expect(await check(made, { now: NOW - 2 * DAY })).toEqual({ ok: false, reason: "expired" });
  });

  it("refuses an issuer that isn't a CA, or whose name isn't the one the certificate names, though its key signed", async () => {
    const validity = { notBefore: NOW - 365 * DAY, notAfter: NOW + 365 * DAY };
    const intermediate = (spec: { subject?: string; issuer?: string; ca?: boolean }) =>
      certificate({ subject: spec.subject ?? "Test CA 1", issuer: spec.issuer ?? "Test Root", key: ca.intermediateKey, signer: ca.rootKey, ca: spec.ca ?? true, ...validity });
    const under = async (spec: Parameters<typeof intermediate>[0]) => check(await attestation({ ...ca, intermediate: await intermediate(spec) }, { appId: APP, clientDataHash: HASH, now: NOW }));
    expect(await under({})).toEqual({ ok: true, environment: "production" });
    // Signed by the intermediate's key, as a CA's would be, but the intermediate may not issue certificates.
    expect(await under({ ca: false })).toEqual({ ok: false, reason: "chain" });
    // The credential certificate names "Test CA 1" as its issuer; the intermediate with that key is called otherwise.
    expect(await under({ subject: "Test CA 2" })).toEqual({ ok: false, reason: "chain" });
    // The intermediate names an issuer that isn't the root, though the root's key signed it.
    expect(await under({ issuer: "Other Root" })).toEqual({ ok: false, reason: "chain" });
  });

  it("refuses what isn't an App Attest object", async () => {
    const refusedAs = async (object: Uint8Array) => (await check({ object, keyId: HASH })).ok === false && (await check({ object, keyId: HASH }));
    expect(await refusedAs(Uint8Array.of(1, 2, 3))).toEqual({ ok: false, reason: "format" });
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, fmt: "packed" }))).toEqual({ ok: false, reason: "format" });
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, x5c: ([leaf]) => [leaf as Uint8Array] }))).toEqual({ ok: false, reason: "format" });
    expect(await refusedAs(cbor({ fmt: "apple-appattest", attStmt: { x5c: [Uint8Array.of(0x30, 0)] }, authData: new Uint8Array(60) }))).toEqual({ ok: false, reason: "format" });
    const made = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW });
    expect(await refusedAs(Uint8Array.of(...made.object, 0))).toEqual({ ok: false, reason: "format" });
    expect(await refusedAs(new Uint8Array(20_000))).toEqual({ ok: false, reason: "format" });
  });

  it("refuses a certificate changed after it was signed", async () => {
    const made = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW });
    // The subject's last letter: "credential" → "credentiam", inside the signed part of the credential certificate.
    const at = made.object.findIndex((_, i) => String.fromCharCode(...made.object.subarray(i, i + 10)) === "credential") + 9;
    const changed = Uint8Array.from(made.object);
    changed[at] = (changed[at] as number) + 1;
    expect(await check({ object: changed, keyId: made.keyId })).toEqual({ ok: false, reason: "chain" });
  });
});
