/**
 * Android key attestation against real device chains: Google's own testdata (github.com/android/keyattestation `testdata/` at
 * ecf7a1c, 02.12.2026, and googlesamples/android-key-attestation at f9846cd; Apache License 2.0, `fixtures/android/NOTICE`), each
 * with the challenge, time, package and signing digest Google's parser read from it (`fixtures/android/chains.json`). These are
 * the 23 cases of the spike that chose this verifier (A033): good RKP and factory chains, revoked, another package, signer or
 * challenge, RKP certificates past their expiry, software and other roots, unlocked devices, tampered, short and extended chains,
 * and two encoding quirks real devices write; beside them, two real chains whose root is revoked under another of its key's
 * serials. Below them, what only a chain of the test's own can reach: a proof accepted over
 * the gate's client data, the status list's age, GrapheneOS's boot keys, and a proof that can't be read.
 */
import { describe, expect, it } from "vitest";
import { base64url, fromBase64 } from "../bytes";
import { nodePlatform } from "../testing";
import { androidKeyAttester, verifyKeyAttestation, type AndroidKeyConfig, type KeyAttestRefusal } from "./androidKey";
import { UNREADABLE } from "./attester";
import { pemsToDer } from "./certificate";
import chainsText from "./fixtures/android/chains.json?raw";
import akita from "./fixtures/android/akita_sdk34_TEE_EC_NONE.pem?raw";
import blueline from "./fixtures/android/blueline_sdk28_TEE_EC_NONE.pem?raw";
import caimanSb from "./fixtures/android/caiman_sdk36_SB_EC_RKP.pem?raw";
import caimanTee from "./fixtures/android/caiman_sdk36_TEE_EC_RKP.pem?raw";
import frankel from "./fixtures/android/frankel_sdk37_TEE_EC_2026.pem?raw";
import samplesStrongBox from "./fixtures/android/googlesamples_EC_StrongBox.pem?raw";
import berBoolean from "./fixtures/android/invalid_malformed_rot_device_locked.pem?raw";
import tagOrder from "./fixtures/android/invalid_tags_not_in_ascending_order.pem?raw";
import marlinEc from "./fixtures/android/marlin_sdk29_TEE_EC_NONE.pem?raw";
import marlinRsa from "./fixtures/android/marlin_sdk29_TEE_RSA_NONE.pem?raw";
import sony from "./fixtures/android/sony-xperia10-iii_sdk33_TEE_EC.pem?raw";
import teguSb from "./fixtures/android/tegu_sdk36_SB_EC_2026_ROOT.pem?raw";
import teguTee from "./fixtures/android/tegu_sdk36_TEE_EC_2026_ROOT.pem?raw";
import tokay from "./fixtures/android/tokay_sdk37_TEE_MLDSA_RKP.pem?raw";
import { GOOGLE_ROOT_KEYS } from "./googleRoots";
import type { Status, StatusSource } from "./revocation";
import { androidAuthority, androidChain, DAY, factoryAuthority } from "./testing";

const platform = nodePlatform();
const meta = JSON.parse(chainsText) as Record<string, { challenge: string; created: number; package: string; digests: string[] }>;
const bytes = (base64: string) => fromBase64(base64) as Uint8Array;
const utf8 = (text: string) => new TextEncoder().encode(text);
/** The spike's "today", 04.12.2026 23:00 UTC: the RKP chains of the testdata have run out by then, the factory ones are kept. */
const TODAY = Date.UTC(2026, 11, 4, 23);
/** Serials Google's list might hold that none of these chains carries; 120 of them, past `MIN_STATUS_ENTRIES`. */
const UNRELATED = Array.from({ length: 120 }, (_, i) => `f00d${i.toString(16)}`);

const statusOf = (revoked: readonly string[], checkedAt: number | null = null): StatusSource => ({
  current: async (now) => ({ revoked: new Set([...UNRELATED, ...revoked]), checkedAt: checkedAt ?? now }) satisfies Status,
});

interface Case {
  chain: Uint8Array[];
  challenge: Uint8Array;
  now: number;
  config: AndroidKeyConfig;
  revoked?: string[];
}

/** A testdata chain with the values Google's parser read beside it, checked at the time it was made. */
function real(pem: string, file: string): Case {
  const m = meta[file]!;
  return { chain: pemsToDer(pem), challenge: bytes(m.challenge), now: m.created, config: { packageName: m.package, signingCertDigests: new Set(m.digests.map((digest) => base64url(bytes(digest)))), roots: GOOGLE_ROOT_KEYS } };
}

const check = (c: Case) => verifyKeyAttestation(platform, c.config, statusOf(c.revoked ?? []), { chain: c.chain, challenge: c.challenge, now: c.now });
const refused = (reason: KeyAttestRefusal) => ({ ok: false, reason });

const tegu = real(teguTee, "tegu_sdk36_TEE_EC_2026_ROOT.pem");
const flipped = (der: Uint8Array, at: number) => Uint8Array.from(der, (byte, index) => (index === at ? byte ^ 0x01 : byte));
/** Google's EC root with the last byte of its serial (84a9…0605) changed: still its key, so still pinned, but another serial. */
function rootSerialChanged(root: Uint8Array): Uint8Array {
  const serial = Uint8Array.from("84a9d0297b0eb58ae7ff0e80de760605".match(/../g)!, (pair) => parseInt(pair, 16));
  const at = root.findIndex((_, index) => serial.every((byte, offset) => root[index + offset] === byte));
  expect(at).toBeGreaterThan(0);
  return flipped(root, at + serial.length - 1);
}

describe("the spike's 23 cases: real device chains", () => {
  it.each<[string, () => Case]>([
    ["good-rkp-tee-2026root", () => tegu],
    ["good-rkp-strongbox-2026root", () => real(teguSb, "tegu_sdk36_SB_EC_2026_ROOT.pem")],
    ["good-rkp-tee-oldroot", () => real(caimanTee, "caiman_sdk36_TEE_EC_RKP.pem")],
    ["good-rkp-strongbox-oldroot", () => real(caimanSb, "caiman_sdk36_SB_EC_RKP.pem")],
    ["good-rkp-tee-android17", () => real(frankel, "frankel_sdk37_TEE_EC_2026.pem")],
    // Its intermediates ran out long ago: a factory chain's expiry is ignored, as Google says.
    ["good-factory-sony-today", () => ({ ...real(sony, "sony-xperia10-iii_sdk33_TEE_EC.pem"), now: TODAY })],
  ])("%s is accepted", async (_, made) => {
    expect(await check(made())).toEqual({ ok: true });
  });

  it.each<[string, () => Case, KeyAttestRefusal]>([
    // No public chain is on Google's list: the tegu chain with its Droid CA3's serial added to it.
    ["revoked-intermediate", () => ({ ...tegu, revoked: ["303a8d67c45a0dda7b0dafbc092f5a824a02ec"] }), "revoked"],
    // A root is trusted by its key, so the serial its certificate shows is anyone's: the key's own serials are checked too.
    ["revoked-root-other-certificate", () => ({ ...real(sony, "sony-xperia10-iii_sdk33_TEE_EC.pem"), now: TODAY, revoked: ["f1c172a699eaf51d"] }), "revoked"],
    ["revoked-root-rewritten-serial", () => ({ ...tegu, chain: [...tegu.chain.slice(0, -1), rootSerialChanged(tegu.chain.at(-1)!)], revoked: ["84a9d0297b0eb58ae7ff0e80de760605"] }), "revoked"],
    ["wrong-package", () => ({ ...tegu, config: { ...tegu.config, packageName: "io.github.pdotwalt.studiumautopilot" } }), "app"],
    ["wrong-signing-digest", () => ({ ...tegu, config: { ...tegu.config, signingCertDigests: new Set([base64url(new Uint8Array(32).fill(7))]) } }), "signer"],
    ["wrong-challenge", () => ({ ...tegu, challenge: utf8("studium-autopilot relay space v1 other") }), "challenge"],
    // RKP certificates live 2 to 10 weeks: the same chains checked today.
    ["expired-rkp-today", () => ({ ...tegu, now: TODAY }), "expired"],
    ["expired-rkp-android17-today", () => ({ ...real(frankel, "frankel_sdk37_TEE_EC_2026.pem"), now: TODAY }), "expired"],
    // AOSP's software keymaster root: what an emulator and a device without secure hardware give.
    ["software-root-ec", () => real(marlinEc, "marlin_sdk29_TEE_EC_NONE.pem"), "root-software"],
    ["software-root-rsa", () => real(marlinRsa, "marlin_sdk29_TEE_RSA_NONE.pem"), "root-software"],
    // googlesamples' StrongBox chain ends in a pre-production root (serialNumber=e35d38c6897d47e8).
    ["other-root-strongbox-sample", () => ({ ...tegu, chain: pemsToDer(samplesStrongBox), now: TODAY }), "root-untrusted"],
    ["unlocked-factory-pixel3", () => ({ ...real(blueline, "blueline_sdk28_TEE_EC_NONE.pem"), now: TODAY }), "boot"],
    ["unlocked-rkp-pixel8", () => real(akita, "akita_sdk34_TEE_EC_NONE.pem"), "boot"],
    // Its leaf's own key is ML-DSA-65, which the verifier never needs.
    ["unlocked-rkp-mldsa-leaf", () => real(tokay, "tokay_sdk37_TEE_MLDSA_RKP.pem"), "boot"],
    ["tampered-leaf", () => ({ ...tegu, chain: [flipped(tegu.chain[0]!, 400), ...tegu.chain.slice(1)] }), "chain"],
    ["missing-intermediate", () => ({ ...tegu, chain: [tegu.chain[0]!, tegu.chain[1]!, tegu.chain[3]!, tegu.chain[4]!] }), "shape"],
    ["extended-chain", () => ({ ...tegu, chain: [tegu.chain[0]!, ...tegu.chain] }), "shape"],
    // deviceLocked written 0x01 is read as true; the chain gets as far as the challenge, which the file doesn't name.
    ["quirk-ber-boolean", () => ({ ...real(blueline, "blueline_sdk28_TEE_EC_NONE.pem"), chain: pemsToDer(berBoolean), challenge: new Uint8Array(), now: TODAY }), "challenge"],
    // Google's "tags out of order" file: its leaf was edited after signing (OpenSSL 3 refuses its signature too).
    ["quirk-tag-order", () => ({ ...real(blueline, "blueline_sdk28_TEE_EC_NONE.pem"), chain: pemsToDer(tagOrder), challenge: new Uint8Array(), now: TODAY }), "chain"],
  ])("%s is refused", async (_, made, reason) => {
    expect(await check(made())).toEqual(refused(reason));
  });
});

const NOW = Date.UTC(2026, 11, 5, 12);
const APP = "io.github.pdotwalt.studiumautopilot";
const DIGEST = new Uint8Array(32).fill(0x5a);
const CLIENT_DATA = "studium-autopilot link v1.challenge.secret";
const ca = await androidAuthority(NOW);
const config: AndroidKeyConfig = { packageName: APP, signingCertDigests: new Set([base64url(new Uint8Array(32).fill(1)), base64url(DIGEST)]), roots: new Set([ca.rootPin]) };
const challenge = await platform.crypto.sha256(utf8(CLIENT_DATA));
const proofOf = async (spec: Partial<Parameters<typeof androidChain>[1]> = {}) => ({
  kind: "android-key",
  chain: await androidChain(ca, { challenge, packageName: APP, digest: DIGEST, now: NOW, ...spec }),
});

describe("the attester over the gate's client data", () => {
  const attester = (status = statusOf([])) => androidKeyAttester(platform, config, status);

  it("accepts a chain over SHA-256 of the client data, and refuses one over other data", async () => {
    expect(await attester().verify(await proofOf(), CLIENT_DATA, NOW)).toEqual({ ok: true });
    expect(await attester().verify(await proofOf(), `${CLIENT_DATA}x`, NOW)).toEqual(refused("challenge"));
  });

  it("refuses every chain while the status list is missing or older than 14 days, and takes a 14-day-old one", async () => {
    const proof = await proofOf();
    expect(await attester({ current: async () => null }).verify(proof, CLIENT_DATA, NOW)).toEqual(refused("status"));
    expect(await attester(statusOf([], NOW - 14 * DAY - 1)).verify(proof, CLIENT_DATA, NOW)).toEqual(refused("status"));
    expect(await attester(statusOf([], NOW - 14 * DAY)).verify(proof, CLIENT_DATA, NOW)).toEqual({ ok: true });
  });

  it("refuses a chain whose attestation certificate, CA or root is on the list, and ignores the leaf's own serial", async () => {
    for (const serial of ["9", "a", "c"]) expect(await attester(statusOf([serial])).verify(await proofOf(), CLIENT_DATA, NOW)).toEqual(refused("revoked"));
    expect(await attester(statusOf(["1"])).verify(await proofOf(), CLIENT_DATA, NOW)).toEqual({ ok: true });
  });

  it("ignores expiry only on a factory chain that ends at Google's RSA root, not on any chain of 4", async () => {
    const chainOf = async (notAfter: number) => {
      const factory = await factoryAuthority(NOW, notAfter);
      const chain = await androidChain(factory, { challenge, packageName: APP, digest: DIGEST, now: NOW });
      return { attester: androidKeyAttester(platform, { ...config, roots: new Set([factory.rootPin]) }, statusOf([])), proof: { kind: "android-key", chain } };
    };
    const valid = await chainOf(NOW + DAY);
    expect(valid.proof.chain).toHaveLength(4);
    expect(await valid.attester.verify(valid.proof, CLIENT_DATA, NOW)).toEqual({ ok: true });
    const expired = await chainOf(NOW - DAY);
    expect(await expired.attester.verify(expired.proof, CLIENT_DATA, NOW)).toEqual(refused("expired"));
  });

  it("takes StrongBox, and a self-signed boot only with one of GrapheneOS's keys", async () => {
    expect(await attester().verify(await proofOf({ level: 2 }), CLIENT_DATA, NOW)).toEqual({ ok: true });
    expect(await attester().verify(await proofOf({ level: 0 }), CLIENT_DATA, NOW)).toEqual(refused("level"));
    const pixel9 = Uint8Array.from("9e6a8f3e0d761a780179f93acd5721ba1ab7c8c537c7761073c0a754b0e932de".match(/../g)!, (pair) => parseInt(pair, 16));
    expect(await attester().verify(await proofOf({ bootState: 1, bootKey: pixel9 }), CLIENT_DATA, NOW)).toEqual({ ok: true });
    expect(await attester().verify(await proofOf({ bootState: 1 }), CLIENT_DATA, NOW)).toEqual(refused("boot"));
    expect(await attester().verify(await proofOf({ bootState: 2 }), CLIENT_DATA, NOW)).toEqual(refused("boot"));
    expect(await attester().verify(await proofOf({ locked: false }), CLIENT_DATA, NOW)).toEqual(refused("boot"));
  });

  it("calls a chain it can't read unreadable, before any check", async () => {
    const { chain } = await proofOf();
    for (const proof of [{}, { chain: "x" }, { chain: [1, 2, 3] }, { chain: [...chain.slice(0, 2), "not base64!", ...chain.slice(3)] }, { chain: [...chain, ...chain] }, { chain: Array.from({ length: 6 }, () => "AAAA".repeat(700)) }]) {
      expect(await attester().verify({ kind: "android-key", ...proof }, CLIENT_DATA, NOW)).toEqual({ ok: false, reason: UNREADABLE });
    }
    expect(await attester().verify({ kind: "android-key", chain: chain.slice(0, 2) }, CLIENT_DATA, NOW)).toEqual(refused("format"));
  });
});
