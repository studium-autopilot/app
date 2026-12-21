/** Core Apple App Attest verification: real sample, binding, root/CA, AAGUID, expiry, tampering. */
import { describe, expect, it } from "vitest";
import { fromBase64 } from "../bytes";
import { nodePlatform } from "../testing";
import { verifyAttestation, type AppAttestConfig } from "./appAttest";
import { APPLE_APP_ATTEST_ROOT } from "./appleRoot";
import { pemToDer } from "./certificate";
import guideText from "./fixtures/apple-guide.json?raw";
import { attestation, authority, certificate, DAY } from "./testing";

const platform = nodePlatform();
const guide = JSON.parse(guideText) as {
  object: string;
  keyId: string;
  appId: string;
  clientData: string;
  sha256: string;
};
const utf8 = (text: string) => new TextEncoder().encode(text);
const NOW = Date.UTC(2026, 10, 23, 12);
const APP = "ABCDE12345.io.github.pdotwalt.studiumautopilot";
const HASH = new Uint8Array(32).fill(7);
const ca = await authority(NOW);
const config: AppAttestConfig = { appId: APP, development: false, root: ca.root };

const check = (
  made: { object: Uint8Array; keyId: Uint8Array },
  overrides: Partial<{ config: AppAttestConfig; now: number; clientDataHash: Uint8Array; keyId: Uint8Array }> = {},
) =>
  verifyAttestation(platform, overrides.config ?? config, {
    object: made.object,
    keyId: overrides.keyId ?? made.keyId,
    clientDataHash: overrides.clientDataHash ?? HASH,
    now: overrides.now ?? NOW,
  });

describe("Apple's official sample", () => {
  const object = fromBase64(guide.object) as Uint8Array;
  const run = (now: number, appId = guide.appId, root = pemToDer(APPLE_APP_ATTEST_ROOT), data = guide.clientData) =>
    verifyAttestation(
      platform,
      { appId, development: false, root },
      { object, keyId: fromBase64(guide.keyId) as Uint8Array, clientDataHash: utf8(data), now },
    );

  it("verifies against Apple's pinned root and refuses expiry, wrong app, challenge or foreign root", async () => {
    const validAt = Date.parse("2026-04-21T18:13:12Z");
    expect(await run(validAt)).toEqual({ ok: true, environment: "production" });
    expect(await run(Date.parse("2026-04-24T00:00:00Z"))).toEqual({ ok: false, reason: "expired" });
    expect(await run(validAt, "1234567890.io.github.pdotwalt.studiumautopilot")).toEqual({ ok: false, reason: "app" });
    expect(await run(validAt, guide.appId, pemToDer(APPLE_APP_ATTEST_ROOT), "other")).toEqual({
      ok: false,
      reason: "nonce",
    });
    expect(await run(validAt, guide.appId, ca.root)).toEqual({ ok: false, reason: "chain" });
  });
});

describe("verifyAttestation invariants", () => {
  it("accepts valid production/dev keys and refuses wrong nonce, key, app, counter, environment or format", async () => {
    const made = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW });
    expect(await check(made)).toEqual({ ok: true, environment: "production" });
    expect(await check(made, { clientDataHash: new Uint8Array(32).fill(8) })).toEqual({ ok: false, reason: "nonce" });
    expect(await check(made, { keyId: new Uint8Array(32) })).toEqual({ ok: false, reason: "key" });
    expect(
      await check(
        await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, credentialId: new Uint8Array(32).fill(9) }),
        { keyId: new Uint8Array(32).fill(9) },
      ),
    ).toEqual({ ok: false, reason: "key" });
    expect(
      await check(await attestation(ca, { appId: "ABCDE12345.com.example.other", clientDataHash: HASH, now: NOW })),
    ).toEqual({ ok: false, reason: "app" });
    expect(await check(await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, counter: 1 }))).toEqual({
      ok: false,
      reason: "counter",
    });
    const dev = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW, aaguid: "appattestdevelop" });
    expect(await check(dev)).toEqual({ ok: false, reason: "environment" });
    expect(await check(dev, { config: { ...config, development: true } })).toEqual({
      ok: true,
      environment: "development",
    });
    expect(await check({ object: Uint8Array.of(1, 2, 3), keyId: HASH })).toEqual({ ok: false, reason: "format" });
  });

  it("refuses foreign roots, non-CA issuers, expiry and tampered certificates", async () => {
    const elsewhere = await authority(NOW);
    expect(await check(await attestation(elsewhere, { appId: APP, clientDataHash: HASH, now: NOW }))).toEqual({
      ok: false,
      reason: "chain",
    });
    const nonCa = await certificate({
      subject: "Test CA 1",
      issuer: "Test Root",
      key: ca.intermediateKey,
      signer: ca.rootKey,
      ca: false,
      notBefore: NOW - 365 * DAY,
      notAfter: NOW + 365 * DAY,
    });
    expect(
      await check(await attestation({ ...ca, intermediate: nonCa }, { appId: APP, clientDataHash: HASH, now: NOW })),
    ).toEqual({ ok: false, reason: "chain" });
    const made = await attestation(ca, { appId: APP, clientDataHash: HASH, now: NOW });
    expect(await check(made, { now: NOW + 3 * DAY })).toEqual({ ok: false, reason: "expired" });
    const at =
      made.object.findIndex((_, i) => String.fromCharCode(...made.object.subarray(i, i + 10)) === "credential") + 9;
    const changed = Uint8Array.from(made.object);
    changed[at] = (changed[at] as number) + 1;
    expect(await check({ object: changed, keyId: made.keyId })).toEqual({ ok: false, reason: "chain" });
  });
});
