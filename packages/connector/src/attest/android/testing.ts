/** Android Key Attestation test fixtures (synthetic CA chains and extension payloads). */
/**
 * Test support, imported only by tests: an App Attest authority of the test's own, so every check of `verifyAttestation` can be
 * reached with an object that is right in every other way. It makes a root and an intermediate (P-384) and, per attestation, a
 * credential certificate for a new P-256 key with the nonce extension, the `authData` and the CBOR object, as a device's
 * `attestKey` returns it. Each part can be changed before it is signed. And an Android key attestation authority of the same kind
 * (`androidAuthority`, `androidChain`): an RKP-shaped chain whose leaf carries a KeyDescription over the test's challenge, so the
 * gates can accept an `android-key` proof that no real device could make for them. Not part of the API.
 */

import { base64url, concatBytes } from "../../bytes";

type Bytes = Uint8Array;
import {
  DAY,
  certificate,
  integer,
  length,
  nameOf,
  newKey,
  seq,
  set,
  sha256,
  spki,
  tlv,
  type KeyPair,
} from "../testing";

const utf8 = (text: string) => new TextEncoder().encode(text);

function explicit(n: number, inner: Bytes): Bytes {
  const number = [n & 0x7f];
  for (let rest = n >> 7; rest > 0; rest >>= 7) number.unshift((rest & 0x7f) | 0x80);
  return concatBytes(Uint8Array.of(0xbf, ...number), length(inner.length), inner);
}
const enumerated = (value: number) => tlv(0x0a, Uint8Array.of(value));

export interface AndroidAuthority {
  /** base64url of SHA-256 of the root's SubjectPublicKeyInfo, as `AndroidKeyConfig.roots` pins it. */
  rootPin: string;
  /** Droid CA2 (O=Google LLC, RKP's mark), Droid CA3 and the root, top last, and the CA3's key. */
  above: Bytes[];
  ca3Key: KeyPair;
  /** The name `above[0]` has, which issues the attestation certificate; `Droid CA3` when absent. */
  issuer?: Bytes;
}

/** A test root, `CN=Droid CA2, O=Google LLC` below it and `Droid CA3` below that (serials 0a, 0b, 0c), valid a year either way. */
export async function androidAuthority(now: number): Promise<AndroidAuthority> {
  const [rootKey, ca2Key, ca3Key] = await Promise.all([newKey("P-384"), newKey("P-384"), newKey("P-256")]);
  const validity = { notBefore: now - 365 * DAY, notAfter: now + 365 * DAY, ca: true };
  const ca2Name = nameOf([
    ["2.5.4.3", "Droid CA2"],
    ["2.5.4.10", "Google LLC"],
  ]);
  const root = await certificate({
    subject: "Test Key Attestation Root",
    issuer: "Test Key Attestation Root",
    key: rootKey,
    signer: rootKey,
    serial: Uint8Array.of(0x0c),
    ...validity,
  });
  const ca2 = await certificate({
    subject: ca2Name,
    issuer: "Test Key Attestation Root",
    key: ca2Key,
    signer: rootKey,
    serial: Uint8Array.of(0x0b),
    ...validity,
  });
  const ca3 = await certificate({
    subject: "Droid CA3",
    issuer: ca2Name,
    key: ca3Key,
    signer: ca2Key,
    serial: Uint8Array.of(0x0a),
    hash: "SHA-256",
    ...validity,
  });
  return { rootPin: base64url(await sha256(await spki(rootKey))), above: [ca3, ca2, root], ca3Key };
}

/**
 * A factory chain's authority below a test root: one batch CA, named by a serialNumber attribute as Google's factory batches are,
 * valid until `notAfter`; a chain over it has 4 certificates.
 */
export async function factoryAuthority(now: number, notAfter: number): Promise<AndroidAuthority> {
  const [rootKey, batchKey] = await Promise.all([newKey("P-384"), newKey("P-256")]);
  const batchName = nameOf([["2.5.4.5", "f00dfactorybatch"]]);
  const valid = { notBefore: now - 365 * DAY, notAfter: now + 365 * DAY, ca: true };
  const root = await certificate({
    subject: "Test Key Attestation Root",
    issuer: "Test Key Attestation Root",
    key: rootKey,
    signer: rootKey,
    serial: Uint8Array.of(0x0c),
    ...valid,
  });
  const batch = await certificate({
    subject: batchName,
    issuer: "Test Key Attestation Root",
    key: batchKey,
    signer: rootKey,
    serial: Uint8Array.of(0x0b),
    ...valid,
    notAfter,
  });
  return {
    rootPin: base64url(await sha256(await spki(rootKey))),
    above: [batch, root],
    ca3Key: batchKey,
    issuer: batchName,
  };
}

export interface AndroidChainSpec {
  /** What the app passed to `setAttestationChallenge`: SHA-256 of the gate's client data. */
  challenge: Bytes;
  packageName: string;
  /** The app's signing-certificate digest. */
  digest: Bytes;
  now: number;
  locked?: boolean;
  /** 0 Verified, 1 SelfSigned, 2 Unverified, 3 Failed. */
  bootState?: number;
  bootKey?: Bytes;
  /** The attestation security level: 1 TEE (default), 2 StrongBox, 0 software. */
  level?: number;
}

/** A key attestation chain as `KeyStore.getCertificateChain` returns it (leaf first), standard base64 as the proof carries it. */
export async function androidChain(ca: AndroidAuthority, spec: AndroidChainSpec): Promise<string[]> {
  const level = spec.level ?? 1;
  const applicationId = seq(
    set(seq(tlv(0x04, utf8(spec.packageName)), integer(Uint8Array.of(1)))),
    set(tlv(0x04, spec.digest)),
  );
  const rootOfTrust = seq(
    tlv(0x04, spec.bootKey ?? new Uint8Array(32).fill(3)),
    tlv(0x01, Uint8Array.of(spec.locked === false ? 0 : 0xff)),
    enumerated(spec.bootState ?? 0),
  );
  const description = seq(
    integer(Uint8Array.of(1, 0x90)),
    enumerated(level),
    integer(Uint8Array.of(1, 0x90)),
    enumerated(level),
    tlv(0x04, spec.challenge),
    tlv(0x04, new Uint8Array()),
    seq(explicit(709, tlv(0x04, applicationId))),
    seq(explicit(702, integer(Uint8Array.of(0))), explicit(704, rootOfTrust)),
  );
  const [attestationKey, leafKey] = await Promise.all([newKey("P-256"), newKey("P-256")]);
  const validity = { notBefore: spec.now - DAY, notAfter: spec.now + 30 * DAY };
  const attestation = await certificate({
    subject: "Test RKP key",
    issuer: ca.issuer ?? "Droid CA3",
    key: attestationKey,
    signer: ca.ca3Key,
    serial: Uint8Array.of(0x09),
    hash: "SHA-256",
    ca: true,
    ...validity,
  });
  const leaf = await certificate({
    subject: "Android Keystore Key",
    issuer: "Test RKP key",
    key: leafKey,
    signer: attestationKey,
    serial: Uint8Array.of(1),
    hash: "SHA-256",
    ...validity,
    extensions: [["1.3.6.1.4.1.11129.2.1.17", description]],
  });
  return [leaf, attestation, ...ca.above].map((der) => btoa(String.fromCharCode(...der)));
}
