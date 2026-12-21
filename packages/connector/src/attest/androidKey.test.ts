/** Core Android key attestation verification against real device chains and synthetic edge cases. */
import { describe, expect, it } from "vitest";
import { base64url, fromBase64 } from "../bytes";
import { nodePlatform } from "../testing";
import { androidKeyAttester, verifyKeyAttestation, type AndroidKeyConfig, type KeyAttestRefusal } from "./androidKey";
import { UNREADABLE } from "./attester";
import { pemsToDer } from "./certificate";
import chainsText from "./fixtures/android/chains.json?raw";
import marlinEc from "./fixtures/android/marlin_sdk29_TEE_EC_NONE.pem?raw";
import sony from "./fixtures/android/sony-xperia10-iii_sdk33_TEE_EC.pem?raw";
import teguTee from "./fixtures/android/tegu_sdk36_TEE_EC_2026_ROOT.pem?raw";
import { GOOGLE_ROOT_KEYS } from "./googleRoots";
import type { Status, StatusSource } from "./revocation";
import { androidAuthority, androidChain, DAY, factoryAuthority } from "./testing";

const platform = nodePlatform();
const meta = JSON.parse(chainsText) as Record<
  string,
  { challenge: string; created: number; package: string; digests: string[] }
>;
const bytes = (base64: string) => fromBase64(base64) as Uint8Array;
const utf8 = (text: string) => new TextEncoder().encode(text);
const TODAY = Date.UTC(2026, 11, 4, 23);
const UNRELATED = Array.from({ length: 120 }, (_, i) => `f00d${i.toString(16)}`);
const statusOf = (revoked: readonly string[], checkedAt: number | null = null): StatusSource => ({
  current: async (now) =>
    ({ revoked: new Set([...UNRELATED, ...revoked]), checkedAt: checkedAt ?? now }) satisfies Status,
});

interface Case {
  chain: Uint8Array[];
  challenge: Uint8Array;
  now: number;
  config: AndroidKeyConfig;
  revoked?: string[];
}

function real(pem: string, file: string): Case {
  const m = meta[file]!;
  return {
    chain: pemsToDer(pem),
    challenge: bytes(m.challenge),
    now: m.created,
    config: {
      packageName: m.package,
      signingCertDigests: new Set(m.digests.map((d) => base64url(bytes(d)))),
      roots: GOOGLE_ROOT_KEYS,
    },
  };
}

const check = (c: Case) =>
  verifyKeyAttestation(platform, c.config, statusOf(c.revoked ?? []), {
    chain: c.chain,
    challenge: c.challenge,
    now: c.now,
  });
const refused = (reason: KeyAttestRefusal) => ({ ok: false, reason });
const tegu = real(teguTee, "tegu_sdk36_TEE_EC_2026_ROOT.pem");
const flipped = (der: Uint8Array, at: number) => Uint8Array.from(der, (b, i) => (i === at ? b ^ 0x01 : b));

describe("real Android device chains", () => {
  it("accepts valid RKP and factory chains", async () => {
    expect(await check(tegu)).toEqual({ ok: true });
    expect(await check({ ...real(sony, "sony-xperia10-iii_sdk33_TEE_EC.pem"), now: TODAY })).toEqual({ ok: true });
  });

  it.each<[string, () => Case, KeyAttestRefusal]>([
    ["revoked-intermediate", () => ({ ...tegu, revoked: ["303a8d67c45a0dda7b0dafbc092f5a824a02ec"] }), "revoked"],
    [
      "revoked-root-other-cert",
      () => ({ ...real(sony, "sony-xperia10-iii_sdk33_TEE_EC.pem"), now: TODAY, revoked: ["f1c172a699eaf51d"] }),
      "revoked",
    ],
    [
      "wrong-package",
      () => ({ ...tegu, config: { ...tegu.config, packageName: "io.github.pdotwalt.studiumautopilot" } }),
      "app",
    ],
    [
      "wrong-signer",
      () => ({
        ...tegu,
        config: { ...tegu.config, signingCertDigests: new Set([base64url(new Uint8Array(32).fill(7))]) },
      }),
      "signer",
    ],
    ["wrong-challenge", () => ({ ...tegu, challenge: utf8("other") }), "challenge"],
    ["expired-rkp", () => ({ ...tegu, now: TODAY }), "expired"],
    ["software-root", () => real(marlinEc, "marlin_sdk29_TEE_EC_NONE.pem"), "root-software"],
    ["tampered-leaf", () => ({ ...tegu, chain: [flipped(tegu.chain[0]!, 400), ...tegu.chain.slice(1)] }), "chain"],
    [
      "missing-intermediate",
      () => ({ ...tegu, chain: [tegu.chain[0]!, tegu.chain[1]!, tegu.chain[3]!, tegu.chain[4]!] }),
      "shape",
    ],
  ])("refuses %s", async (_, made, reason) => {
    expect(await check(made())).toEqual(refused(reason));
  });
});

const NOW = Date.UTC(2026, 11, 5, 12);
const APP = "io.github.pdotwalt.studiumautopilot";
const DIGEST = new Uint8Array(32).fill(0x5a);
const CLIENT_DATA = "studium-autopilot link v1.challenge.secret";
const ca = await androidAuthority(NOW);
const config: AndroidKeyConfig = {
  packageName: APP,
  signingCertDigests: new Set([base64url(DIGEST)]),
  roots: new Set([ca.rootPin]),
};
const challenge = await platform.crypto.sha256(utf8(CLIENT_DATA));
const proofOf = async (spec: Partial<Parameters<typeof androidChain>[1]> = {}) => ({
  kind: "android-key",
  chain: await androidChain(ca, { challenge, packageName: APP, digest: DIGEST, now: NOW, ...spec }),
});

describe("androidKeyAttester", () => {
  const attester = (status = statusOf([])) => androidKeyAttester(platform, config, status);

  it("binds client data, checks status age (14d), revocation, boot state and unreadable shapes", async () => {
    const proof = await proofOf();
    expect(await attester().verify(proof, CLIENT_DATA, NOW)).toEqual({ ok: true });
    expect(await attester().verify(proof, `${CLIENT_DATA}x`, NOW)).toEqual(refused("challenge"));
    expect(await attester({ current: async () => null }).verify(proof, CLIENT_DATA, NOW)).toEqual(refused("status"));
    expect(await attester(statusOf([], NOW - 14 * DAY - 1)).verify(proof, CLIENT_DATA, NOW)).toEqual(refused("status"));
    expect(await attester(statusOf(["9"])).verify(proof, CLIENT_DATA, NOW)).toEqual(refused("revoked"));
    expect(await attester().verify(await proofOf({ level: 0 }), CLIENT_DATA, NOW)).toEqual(refused("level"));
    expect(await attester().verify(await proofOf({ locked: false }), CLIENT_DATA, NOW)).toEqual(refused("boot"));
    expect(await attester().verify({ kind: "android-key", chain: "x" }, CLIENT_DATA, NOW)).toEqual({
      ok: false,
      reason: UNREADABLE,
    });
  });

  it("ignores expiry only on Google RSA factory chains, not arbitrary 4-cert chains", async () => {
    const factory = await factoryAuthority(NOW, NOW - DAY);
    const chain = await androidChain(factory, { challenge, packageName: APP, digest: DIGEST, now: NOW });
    const a = androidKeyAttester(platform, { ...config, roots: new Set([factory.rootPin]) }, statusOf([]));
    expect(await a.verify({ kind: "android-key", chain }, CLIENT_DATA, NOW)).toEqual(refused("expired"));
  });
});
