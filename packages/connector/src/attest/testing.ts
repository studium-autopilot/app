/**
 * Test support, imported only by tests: an App Attest authority of the test's own, so every check of `verifyAttestation` can be
 * reached with an object that is right in every other way. It makes a root and an intermediate (P-384) and, per attestation, a
 * credential certificate for a new P-256 key with the nonce extension, the `authData` and the CBOR object, as a device's
 * `attestKey` returns it. Each part can be changed before it is signed. And an Android key attestation authority of the same kind
 * (`androidAuthority`, `androidChain`): an RKP-shaped chain whose leaf carries a KeyDescription over the test's challenge, so the
 * gates can accept an `android-key` proof that no real device could make for them. Not part of the API.
 */
import { fromDayNumber } from "@studium-autopilot/core";
import { concatBytes } from "../bytes";

type Bytes = Uint8Array;
/** WebCrypto in Node's types takes only bytes over a plain ArrayBuffer, which all of these are. */
const plain = (bytes: Bytes) => bytes as Uint8Array<ArrayBuffer>;
const subtle = globalThis.crypto.subtle;

export const length = (n: number): Bytes =>
  n < 0x80 ? Uint8Array.of(n) : n < 0x100 ? Uint8Array.of(0x81, n) : Uint8Array.of(0x82, n >> 8, n & 0xff);
export const tlv = (tag: number, ...parts: Bytes[]): Bytes => {
  const value = concatBytes(...parts);
  return concatBytes(Uint8Array.of(tag), length(value.length), value);
};
export const seq = (...parts: Bytes[]) => tlv(0x30, ...parts);
export const set = (...parts: Bytes[]) => tlv(0x31, ...parts);
const utf8 = (text: string) => new TextEncoder().encode(text);

export function oid(dotted: string): Bytes {
  const [a, b, ...rest] = dotted.split(".").map(Number) as [number, number, ...number[]];
  const out = [40 * a + b];
  for (const part of rest) {
    const bytes = [part & 0x7f];
    for (let value = part >> 7; value > 0; value >>= 7) bytes.unshift((value & 0x7f) | 0x80);
    out.push(...bytes);
  }
  return tlv(0x06, Uint8Array.from(out));
}

export const integer = (value: Bytes) => tlv(0x02, value[0]! & 0x80 ? concatBytes(Uint8Array.of(0), value) : value);
/** A distinguished name of these attributes, each in its own RDN: `[["2.5.4.3", "Droid CA2"], ["2.5.4.10", "Google LLC"]]`. */
export const nameOf = (attributes: readonly [string, string][]) =>
  seq(...attributes.map(([type, text]) => set(seq(oid(type), tlv(0x0c, utf8(text))))));
const name = (cn: string | Bytes) => (typeof cn === "string" ? nameOf([["2.5.4.3", cn]]) : cn);
/** UTCTime of `ms`. */
function time(ms: number): Bytes {
  const date = fromDayNumber(Math.floor(ms / DAY))
    .replace(/-/g, "")
    .slice(2);
  const seconds = Math.floor((ms % DAY) / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return tlv(
    0x17,
    utf8(`${date}${two(Math.floor(seconds / 3600))}${two(Math.floor(seconds / 60) % 60)}${two(seconds % 60)}Z`),
  );
}

/** WebCrypto's r ‖ s as DER ECDSA-Sig-Value. */
function derSignature(raw: Bytes): Bytes {
  const half = raw.length / 2;
  const trim = (part: Bytes) => {
    let at = 0;
    while (at < part.length - 1 && part[at] === 0) at++;
    return part.subarray(at);
  };
  return seq(integer(trim(raw.subarray(0, half))), integer(trim(raw.subarray(half))));
}

export interface KeyPair {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  curve: "P-256" | "P-384";
}

export const newKey = async (curve: "P-256" | "P-384"): Promise<KeyPair> => ({
  ...((await subtle.generateKey({ name: "ECDSA", namedCurve: curve }, true, ["sign", "verify"])) as {
    privateKey: CryptoKey;
    publicKey: CryptoKey;
  }),
  curve,
});
export const spki = async (key: KeyPair) => new Uint8Array(await subtle.exportKey("spki", key.publicKey));
export const pointOf = async (key: KeyPair) => new Uint8Array(await subtle.exportKey("raw", key.publicKey));

export interface CertificateSpec {
  /** A common name, or a whole name's DER (`nameOf`). */
  subject: string | Bytes;
  issuer: string | Bytes;
  /** The serial's bytes (positive), else 01020304. */
  serial?: Bytes;
  key: KeyPair;
  signer: KeyPair;
  notBefore: number;
  notAfter: number;
  ca?: boolean;
  /** Extra extensions: OID and the extension's value (inside its OCTET STRING), and whether it is marked critical. */
  extensions?: readonly ([string, Bytes] | [string, Bytes, boolean])[];
  /** Extensions as whole DER, after the others (a malformed one). */
  rawExtensions?: readonly Bytes[];
  /** Sign with SHA-384 (as Apple's CAs do) or SHA-256. */
  hash?: "SHA-256" | "SHA-384";
  /** Change the signed part after signing (a tampered certificate). */
  tamper?: (tbs: Bytes) => Bytes;
}

export async function certificate(spec: CertificateSpec): Promise<Bytes> {
  const hash = spec.hash ?? "SHA-384";
  const algorithm = seq(oid(hash === "SHA-384" ? "1.2.840.10045.4.3.3" : "1.2.840.10045.4.3.2"));
  const extensions = [
    ...(spec.ca
      ? [seq(oid("2.5.29.19"), tlv(0x01, Uint8Array.of(0xff)), tlv(0x04, seq(tlv(0x01, Uint8Array.of(0xff)))))]
      : []),
    ...(spec.extensions ?? []).map(([id, value, critical]) =>
      seq(oid(id), ...(critical ? [tlv(0x01, Uint8Array.of(0xff))] : []), tlv(0x04, value)),
    ),
    ...(spec.rawExtensions ?? []),
  ];
  const tbs = seq(
    tlv(0xa0, integer(Uint8Array.of(2))),
    integer(spec.serial ?? Uint8Array.of(1, 2, 3, 4)),
    algorithm,
    name(spec.issuer),
    seq(time(spec.notBefore), time(spec.notAfter)),
    name(spec.subject),
    await spki(spec.key),
    ...(extensions.length ? [tlv(0xa3, seq(...extensions))] : []),
  );
  const signature = new Uint8Array(await subtle.sign({ name: "ECDSA", hash }, spec.signer.privateKey, plain(tbs)));
  return seq(spec.tamper ? spec.tamper(tbs) : tbs, algorithm, tlv(0x03, Uint8Array.of(0), derSignature(signature)));
}

/** CBOR of the shapes an attestation object has: unsigned numbers, bytes, text, arrays and maps with text keys. */
export type CborIn = number | Bytes | string | CborIn[] | { [key: string]: CborIn };
const head = (major: number, n: number): Bytes =>
  n < 24
    ? Uint8Array.of((major << 5) | n)
    : n < 0x100
      ? Uint8Array.of((major << 5) | 24, n)
      : n < 0x10000
        ? Uint8Array.of((major << 5) | 25, n >> 8, n & 0xff)
        : Uint8Array.of((major << 5) | 26, n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff);
export function cbor(value: CborIn): Bytes {
  if (typeof value === "number") return head(0, value);
  if (value instanceof Uint8Array) return concatBytes(head(2, value.length), value);
  if (typeof value === "string") return concatBytes(head(3, utf8(value).length), utf8(value));
  if (Array.isArray(value)) return concatBytes(head(4, value.length), ...value.map(cbor));
  const entries = Object.entries(value);
  return concatBytes(head(5, entries.length), ...entries.flatMap(([key, item]) => [cbor(key), cbor(item)]));
}

export const sha256 = async (data: Bytes) => new Uint8Array(await subtle.digest("SHA-256", plain(data)));
export const DAY = 86_400_000;
export const NONCE_OID = "1.2.840.113635.100.8.2";

export interface Authority {
  root: Bytes;
  intermediate: Bytes;
  rootKey: KeyPair;
  intermediateKey: KeyPair;
}

/** A root and an intermediate valid from a year before `now` to a year after. */
export async function authority(now: number): Promise<Authority> {
  const rootKey = await newKey("P-384");
  const intermediateKey = await newKey("P-384");
  const validity = { notBefore: now - 365 * DAY, notAfter: now + 365 * DAY };
  const root = await certificate({
    subject: "Test Root",
    issuer: "Test Root",
    key: rootKey,
    signer: rootKey,
    ca: true,
    ...validity,
  });
  const intermediate = await certificate({
    subject: "Test CA 1",
    issuer: "Test Root",
    key: intermediateKey,
    signer: rootKey,
    ca: true,
    ...validity,
  });
  return { root, intermediate, rootKey, intermediateKey };
}

export interface AttestationSpec {
  appId: string;
  clientDataHash: Bytes;
  now: number;
  aaguid?: string;
  counter?: number;
  /** The credential id `authData` names, else the key id. */
  credentialId?: Bytes;
  /** The nonce the certificate carries, else the right one. */
  nonce?: (right: Bytes) => Bytes;
  leafCurve?: "P-256" | "P-384";
  leafValidity?: { notBefore: number; notAfter: number };
  /** Signs the credential certificate with another key than the intermediate's. */
  leafSigner?: KeyPair;
  /** The object's other fields. */
  fmt?: string;
  x5c?: (chain: Bytes[]) => CborIn;
}

/** An attestation object for a new key, and the key's id (SHA-256 of its public point). */
export async function attestation(ca: Authority, spec: AttestationSpec): Promise<{ object: Bytes; keyId: Bytes }> {
  const key = await newKey(spec.leafCurve ?? "P-256");
  const keyId = await sha256(await pointOf(key));
  const credentialId = spec.credentialId ?? keyId;
  const counter = spec.counter ?? 0;
  const authData = concatBytes(
    await sha256(utf8(spec.appId)),
    Uint8Array.of(0x40),
    Uint8Array.of(counter >>> 24, (counter >> 16) & 0xff, (counter >> 8) & 0xff, counter & 0xff),
    utf8(spec.aaguid ?? "appattest\0\0\0\0\0\0\0"),
    Uint8Array.of(credentialId.length >> 8, credentialId.length & 0xff),
    credentialId,
    cbor({ "1": 2 }),
  );
  const right = await sha256(concatBytes(authData, spec.clientDataHash));
  const nonce = spec.nonce ? spec.nonce(right) : right;
  const leaf = await certificate({
    subject: "credential",
    issuer: "Test CA 1",
    key,
    signer: spec.leafSigner ?? ca.intermediateKey,
    hash: "SHA-256",
    ...(spec.leafValidity ?? { notBefore: spec.now - DAY, notAfter: spec.now + 2 * DAY }),
    extensions: [[NONCE_OID, seq(tlv(0xa1, tlv(0x04, nonce)))]],
  });
  const chain = [leaf, ca.intermediate];
  const object = cbor({
    fmt: spec.fmt ?? "apple-appattest",
    attStmt: { x5c: spec.x5c ? spec.x5c(chain) : chain, receipt: Uint8Array.of(1, 2, 3) },
    authData,
  });
  return { object, keyId };
}

/** `[n] EXPLICIT inner` with a high tag number (KeyMint's 700s): 0xBF, n in base 128, then the length. */
export {
  androidAuthority,
  androidChain,
  factoryAuthority,
  type AndroidAuthority,
  type AndroidChainSpec,
} from "./android/testing";
