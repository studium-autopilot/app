/**
 * Checks an App Attest attestation object as Apple's "Validating apps that connect to your server" lists it: the chain from the
 * credential certificate through Apple's intermediate to the pinned root, valid now; the nonce in the credential certificate is
 * SHA-256(authData ‖ clientDataHash); the key's SHA-256 is the key id; `authData` names this app (`rpIdHash`), counter 0, an App
 * Attest AAGUID of an accepted environment, and the key id as its credential id. The receipt is not read: it is for Apple's fraud
 * metric, which this server doesn't ask. Every refusal is named, for tests and the log; the app is told only that it was refused.
 */
import { concatBytes, fromBase64, sameBytes as equal } from "../bytes";
import type { Platform } from "../crypto";
import { UNREADABLE, type Attester } from "./attester";
import { readCbor, isBytes, isMap, type CborValue } from "./cbor";
import { parseCertificate, signedBy, type Certificate } from "./certificate";
import { children, contextTag, expect, readWhole, TAG } from "./der";

const NONCE_EXTENSION = "1.2.840.113635.100.8.2";
const AAGUID = {
  production: "appattest\0\0\0\0\0\0\0",
  development: "appattestdevelop",
} as const;
/** Large enough for Apple's objects (5–6 KB), small enough that a request can't make the reader work. */
export const MAX_ATTESTATION_BYTES = 16_384;
/** The base64 of `MAX_ATTESTATION_BYTES`: longer text isn't decoded. */
const MAX_ATTESTATION_TEXT = Math.ceil(MAX_ATTESTATION_BYTES / 3) * 4;

export interface AppAttestConfig {
  /** `<team id>.<bundle id>`, as `rpIdHash` hashes it. */
  appId: string;
  /** Also accept keys of the development environment (a debug build without the production entitlement). */
  development: boolean;
  /** The pinned root as DER: Apple's (`APPLE_APP_ATTEST_ROOT`), a test's own in tests. */
  root: Uint8Array;
}

export type AttestRefusal =
  /** Not CBOR, not `apple-appattest`, a part missing, or a certificate this reader doesn't accept. */
  | "format"
  /** A signature or issuer that doesn't lead to the pinned root. */
  | "chain"
  /** A certificate of the chain not valid now. */
  | "expired"
  /** The credential certificate's nonce isn't this request's. */
  | "nonce"
  /** The key isn't the one the app named, or `authData`'s credential id isn't it. */
  | "key"
  /** Another app's key. */
  | "app"
  | "counter"
  /** A development key where only production is accepted, or no App Attest AAGUID. */
  | "environment";

export type AttestationCheck =
  | { ok: true; environment: "production" | "development" }
  | { ok: false; reason: AttestRefusal };

/** `cert` was signed by `issuer`: issuer names match and the signature verifies under the issuer's key. */
/** The nonce the credential certificate carries: SEQUENCE { [1] { OCTET STRING } }. */
function nonceOf(cert: Certificate): Uint8Array | null {
  const value = cert.extensions.get(NONCE_EXTENSION);
  if (!value) return null;
  const tagged = children(expect(readWhole(value), TAG.sequence)).find((element) => element.tag === contextTag(1));
  if (!tagged) return null;
  const [nonce] = children(tagged);
  return expect(nonce, TAG.octetString).value;
}

interface AuthData {
  rpIdHash: Uint8Array;
  counter: number;
  aaguid: string;
  credentialId: Uint8Array;
}

function readAuthData(bytes: Uint8Array): AuthData | null {
  // rpIdHash 32, flags 1, counter 4, AAGUID 16, credential id length 2, credential id, then its COSE key.
  if (bytes.length < 55) return null;
  const counter =
    ((bytes[33] as number) << 24) +
    ((bytes[34] as number) << 16) +
    ((bytes[35] as number) << 8) +
    (bytes[36] as number);
  const length = ((bytes[53] as number) << 8) + (bytes[54] as number);
  if (55 + length > bytes.length || !((bytes[32] as number) & 0x40)) return null;
  return {
    rpIdHash: bytes.subarray(0, 32),
    counter: counter >>> 0,
    aaguid: String.fromCharCode(...bytes.subarray(37, 53)),
    credentialId: bytes.subarray(55, 55 + length),
  };
}

const isEcdsa = (cert: Certificate) => cert.key.kind === "ec" && cert.signature?.kind === "ecdsa";

interface Parsed {
  leaf: Certificate;
  intermediate: Certificate;
  authData: Uint8Array;
}

function parse(platform: Platform, object: Uint8Array): Parsed | null {
  let top: CborValue;
  try {
    top = readCbor(object, platform.utf8Decode);
  } catch {
    return null;
  }
  if (!isMap(top) || top.get("fmt") !== "apple-appattest") return null;
  const statement = top.get("attStmt");
  const authData = top.get("authData");
  if (!isMap(statement) || !isBytes(authData)) return null;
  const chain = statement.get("x5c");
  if (!Array.isArray(chain) || chain.length !== 2 || !chain.every(isBytes)) return null;
  try {
    const [leaf, intermediate] = (chain as Uint8Array[]).map(parseCertificate) as [Certificate, Certificate];
    // Apple's CAs sign with ECDSA and certify EC keys only: anything else isn't an App Attest chain.
    return isEcdsa(leaf) && isEcdsa(intermediate) ? { leaf, intermediate, authData } : null;
  } catch {
    return null;
  }
}

/**
 * Whether `object` attests the key `keyId` (raw SHA-256 of its public point) for this app, over `clientDataHash`, at `now`.
 */
export async function verifyAttestation(
  platform: Platform,
  config: AppAttestConfig,
  input: { object: Uint8Array; keyId: Uint8Array; clientDataHash: Uint8Array; now: number },
): Promise<AttestationCheck> {
  const refuse = (reason: AttestRefusal): AttestationCheck => ({ ok: false, reason });
  if (input.object.length > MAX_ATTESTATION_BYTES) return refuse("format");
  const parsed = parse(platform, input.object);
  let root: Certificate;
  try {
    root = parseCertificate(config.root);
  } catch {
    return refuse("chain");
  }
  if (!parsed) return refuse("format");
  const { leaf, intermediate } = parsed;
  // Apple's CAs say they are; Android's attestation certificates often don't, so only App Attest asks.
  if (
    !intermediate.ca ||
    !root.ca ||
    !(await signedBy(platform, leaf, intermediate)) ||
    !(await signedBy(platform, intermediate, root))
  )
    return refuse("chain");
  if ([leaf, intermediate, root].some((cert) => input.now < cert.notBefore || input.now > cert.notAfter))
    return refuse("expired");

  let nonce: Uint8Array | null;
  try {
    nonce = nonceOf(leaf);
  } catch {
    nonce = null;
  }
  const expected = await platform.crypto.sha256(concatBytes(parsed.authData, input.clientDataHash));
  if (!nonce || !equal(nonce, expected)) return refuse("nonce");
  if (
    leaf.key.kind !== "ec" ||
    leaf.key.curve !== "P-256" ||
    !equal(await platform.crypto.sha256(leaf.key.point), input.keyId)
  )
    return refuse("key");

  const authData = readAuthData(parsed.authData);
  if (!authData) return refuse("format");
  if (!equal(authData.rpIdHash, await platform.crypto.sha256(platform.utf8Encode(config.appId)))) return refuse("app");
  if (authData.counter !== 0) return refuse("counter");
  const environment =
    authData.aaguid === AAGUID.production
      ? "production"
      : authData.aaguid === AAGUID.development
        ? "development"
        : null;
  if (environment === null || (environment === "development" && !config.development)) return refuse("environment");
  if (!equal(authData.credentialId, input.keyId)) return refuse("key");
  return { ok: true, environment };
}

/**
 * Kind `app-attest` (iPhone, iPad) for both gates: the proof is `{key_id, object}`, both standard base64 as Apple's frameworks
 * write them, and the key id 32 bytes.
 */
export function appAttester(platform: Platform, config: AppAttestConfig): Attester {
  return {
    kind: "app-attest",
    async verify(proof, clientData, now) {
      const keyId = typeof proof.key_id === "string" ? fromBase64(proof.key_id) : null;
      const object =
        typeof proof.object === "string" && proof.object.length <= MAX_ATTESTATION_TEXT
          ? fromBase64(proof.object)
          : null;
      if (keyId === null || keyId.length !== 32 || object === null) return { ok: false, reason: UNREADABLE };
      const clientDataHash = await platform.crypto.sha256(platform.utf8Encode(clientData));
      const check = await verifyAttestation(platform, config, { object, keyId, clientDataHash, now });
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    },
  };
}
