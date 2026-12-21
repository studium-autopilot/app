/**
 * The parts of an X.509 certificate (RFC 5280) that App Attest's and Android key attestation's chains need: the signed part, its
 * signature and algorithm, the serial, issuer and subject as DER (compared byte for byte) and the subject's few attributes a
 * verifier reads, validity, the public key and the extensions by OID. Signatures: ECDSA with SHA-256 or SHA-384 on P-256 or P-384
 * (Apple's CAs, Android's RKP chains) and RSASSA-PKCS1-v1_5 with SHA-256 (Google's RSA-4096 root and factory intermediates). An
 * algorithm or key this reader can't verify with is kept as unknown (`signature: null`, key `other`), never guessed: a leaf's own
 * key is never used to verify anything (Android 17 makes ML-DSA leaves), and a verifier refuses what it needs and can't check.
 */
import { fromBase64, sameBytes } from "../bytes";
import type { Platform } from "../crypto";
import {
  bitStringBytes,
  booleanOf,
  children,
  contextTag,
  expect,
  oidOf,
  rawSignature,
  readWhole,
  serialHex,
  TAG,
  timeOf,
  type Tlv,
} from "./der";

const EC_PUBLIC_KEY = "1.2.840.10045.2.1";
const RSA_ENCRYPTION = "1.2.840.113549.1.1.1";
const CURVES: Record<string, { name: "P-256" | "P-384"; size: number }> = {
  "1.2.840.10045.3.1.7": { name: "P-256", size: 32 },
  "1.3.132.0.34": { name: "P-384", size: 48 },
};
export type SignatureAlgorithm = { kind: "ecdsa"; hash: "SHA-256" | "SHA-384" } | { kind: "rsa"; hash: "SHA-256" };
const SIGNATURES: Record<string, SignatureAlgorithm> = {
  "1.2.840.10045.4.3.2": { kind: "ecdsa", hash: "SHA-256" },
  "1.2.840.10045.4.3.3": { kind: "ecdsa", hash: "SHA-384" },
  "1.2.840.113549.1.1.11": { kind: "rsa", hash: "SHA-256" },
};
const BASIC_CONSTRAINTS = "2.5.29.19";
/**
 * The extensions a certificate may mark critical: RFC 5280 tells a verifier to refuse one it doesn't know. basicConstraints and
 * keyUsage, as Google's, Apple's and the devices' certificates mark them.
 */
const KNOWN_CRITICAL: ReadonlySet<string> = new Set([BASIC_CONSTRAINTS, "2.5.29.15"]);

/** The subject attributes a verifier reads, by OID: Android's chain shape is told by them (`androidKey.ts`). */
export const ATTRIBUTE = { commonName: "2.5.4.3", serialNumber: "2.5.4.5", organization: "2.5.4.10" } as const;

export type PublicKey =
  | { kind: "ec"; curve: "P-256" | "P-384"; size: number; spki: Uint8Array; point: Uint8Array }
  | { kind: "rsa"; spki: Uint8Array }
  | { kind: "other"; spki: Uint8Array };

export interface Certificate {
  /** The DER of the signed part, what the issuer's signature covers. */
  tbs: Uint8Array;
  /** How the issuer signed it; null for an algorithm this reader can't verify. */
  signature: SignatureAlgorithm | null;
  /** The signature value as the certificate carries it: DER ECDSA-Sig-Value, or RSA's bytes. */
  signatureValue: Uint8Array;
  /** Lowercase hex without leading zeros (`serialHex`). */
  serial: string;
  issuer: Uint8Array;
  subject: Uint8Array;
  /** The subject's attributes by OID, as text (only ASCII values are compared); a repeated one keeps the last. */
  subjectAttributes: ReadonlyMap<string, string>;
  notBefore: number;
  notAfter: number;
  key: PublicKey;
  /** Each extension's value (the OCTET STRING's contents) by OID; a repeated OID is refused. */
  extensions: ReadonlyMap<string, Uint8Array>;
  /** basicConstraints says cA. */
  ca: boolean;
}

function algorithmOid(element: Tlv | undefined): string {
  const [oid] = children(expect(element, TAG.sequence));
  return oidOf(expect(oid, TAG.oid));
}

function extensionsOf(element: Tlv | undefined): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  if (!element) return out;
  const [list] = children(expect(element, contextTag(3)));
  for (const extension of children(expect(list, TAG.sequence))) {
    // extnID, critical BOOLEAN (absent when false), extnValue: nothing else.
    const parts = children(expect(extension, TAG.sequence));
    if (parts.length !== 2 && parts.length !== 3) throw new Error("extension");
    const oid = oidOf(expect(parts[0], TAG.oid));
    const value = expect(parts[parts.length - 1], TAG.octetString).value;
    const critical = parts.length === 3 && booleanOf(expect(parts[1], TAG.boolean));
    if (critical && !KNOWN_CRITICAL.has(oid)) throw new Error("critical extension");
    if (out.has(oid)) throw new Error("repeated extension");
    out.set(oid, value);
  }
  return out;
}

function isCa(extensions: ReadonlyMap<string, Uint8Array>): boolean {
  const value = extensions.get(BASIC_CONSTRAINTS);
  if (!value) return false;
  const [flag] = children(expect(readWhole(value), TAG.sequence));
  return flag?.tag === TAG.boolean && flag.value.length === 1 && flag.value[0] === 0xff;
}

function attributesOf(name: Tlv): Map<string, string> {
  const out = new Map<string, string>();
  for (const rdn of children(expect(name, TAG.sequence))) {
    for (const pair of children(expect(rdn, TAG.set))) {
      const [type, value] = children(expect(pair, TAG.sequence));
      if (type && value) out.set(oidOf(type), String.fromCharCode(...value.value));
    }
  }
  return out;
}

function keyOf(keyInfo: Tlv): PublicKey {
  const [keyAlgorithm, keyBits] = children(expect(keyInfo, TAG.sequence));
  const [keyType, parameters] = children(expect(keyAlgorithm, TAG.sequence));
  const type = oidOf(expect(keyType, TAG.oid));
  const bits = bitStringBytes(expect(keyBits, TAG.bitString));
  if (type === EC_PUBLIC_KEY) {
    const curve = parameters?.tag === TAG.oid ? CURVES[oidOf(parameters)] : undefined;
    if (!curve) return { kind: "other", spki: keyInfo.raw };
    if (bits.length !== 1 + 2 * curve.size || bits[0] !== 4) throw new Error("key point");
    return { kind: "ec", curve: curve.name, size: curve.size, spki: keyInfo.raw, point: bits };
  }
  return { kind: type === RSA_ENCRYPTION ? "rsa" : "other", spki: keyInfo.raw };
}

/** The certificate in `der`; throws on anything this reader doesn't accept. */
export function parseCertificate(der: Uint8Array): Certificate {
  const [tbsElement, algorithm, signatureValue, extra] = children(expect(readWhole(der), TAG.sequence));
  if (extra) throw new Error("certificate");
  const tbs = expect(tbsElement, TAG.sequence);
  const fields = children(tbs);
  // [0] version (v3), serial, signature algorithm, issuer, validity, subject, key, then optional [1] [2] [3].
  const offset = fields[0]?.tag === contextTag(0) ? 1 : 0;
  const [serial, inner, issuer, validity, subject, keyInfo, ...rest] = fields.slice(offset);
  const outer = algorithmOid(algorithm);
  if (algorithmOid(inner) !== outer) throw new Error("signature algorithm");
  const [notBefore, notAfter] = children(expect(validity, TAG.sequence));
  if (!notBefore || !notAfter) throw new Error("validity");
  const extensions = extensionsOf(rest.find((field) => field.tag === contextTag(3)));
  return {
    tbs: tbs.raw,
    signature: SIGNATURES[outer] ?? null,
    signatureValue: bitStringBytes(expect(signatureValue, TAG.bitString)),
    serial: serialHex(serial),
    issuer: expect(issuer, TAG.sequence).raw,
    subject: expect(subject, TAG.sequence).raw,
    subjectAttributes: attributesOf(subject as Tlv),
    notBefore: timeOf(notBefore),
    notAfter: timeOf(notAfter),
    key: keyOf(expect(keyInfo, TAG.sequence)),
    extensions,
    ca: isCa(extensions),
  };
}

/** Whether `issuer` names and signed `cert`: false for an algorithm or key this reader can't verify with, never a throw. */
export async function signedBy(platform: Platform, cert: Certificate, issuer: Certificate): Promise<boolean> {
  const { signature, signatureValue, tbs } = cert;
  const key = issuer.key;
  if (!sameBytes(cert.issuer, issuer.subject)) return false;
  try {
    if (signature?.kind === "ecdsa" && key.kind === "ec")
      return await platform.crypto.ecdsaVerify(
        key.curve,
        signature.hash,
        key.spki,
        rawSignature(signatureValue, key.size),
        tbs,
      );
    return (
      signature?.kind === "rsa" &&
      key.kind === "rsa" &&
      (await platform.crypto.rsaVerify(signature.hash, key.spki, signatureValue, tbs))
    );
  } catch {
    return false;
  }
}

const PEM = /-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/g;

/** Each PEM certificate's DER in `text`, in order. */
export function pemsToDer(text: string): Uint8Array[] {
  return [...text.matchAll(PEM)].map((match) => {
    const der = fromBase64(match[1]!.replace(/\s+/g, ""));
    if (!der) throw new Error("pem");
    return der;
  });
}

/** A PEM certificate's DER. */
export function pemToDer(pem: string): Uint8Array {
  const [der] = pemsToDer(pem);
  if (!der) throw new Error("pem");
  return der;
}
