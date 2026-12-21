/**
 * Android key attestation, checked as developer.android.com › "Verify hardware-backed key pairs with key attestation" lists it and
 * as Google's verifier (github.com/android/keyattestation at ecf7a1c, 02.12.2026) does: the root's key pinned to Google's; the
 * chain's shape fixed by how the device was provisioned (RKP 5 certificates, factory 4); the extension in the leaf and nowhere
 * else; each certificate issued and signed by the next; validity at now for every certificate but the leaf (its dates are set on
 * the device) and the root (pinned by key), with expiry ignored on factory chains (Google: "continue trusting certificates that
 * chain to the root with the subject SERIALNUMBER=f92009e853b6b045, regardless of certificate validity period": so only on factory
 * chains that end at that key) and enforced on all others; no certificate on Google's status list, the root's by the serials Google
 * gave its key (a root's certificate is trusted by its key alone, so its serial is the sender's to choose); then the extension
 * against this app and this request. Nothing is fetched:
 * the status list is the one the Worker's cron keeps (`revocation.ts`).
 */
import { base64url, fromBase64, sameBytes } from "../bytes";
import type { Platform } from "../crypto";
import { UNREADABLE, type Attester } from "./attester";
import { ATTRIBUTE, parseCertificate, signedBy, type Certificate } from "./certificate";
import {
  GOOGLE_ROOT_KEYS,
  GOOGLE_ROOT_SERIALS,
  GOOGLE_RSA_ROOT_KEY,
  pinOf,
  SELF_SIGNED_BOOT_KEYS,
  SOFTWARE_ROOT_KEYS,
} from "./googleRoots";
import { KEY_DESCRIPTION_OID, parseKeyDescription } from "./keyDescription";
import { statusUsable, type StatusSource } from "./revocation";

export interface AndroidKeyConfig {
  /** The application id Android reports, e.g. `io.github.pdotwalt.studiumautopilot`. */
  packageName: string;
  /** base64url of SHA-256 of the app's signing certificate (Play App Signing's); more than one across a key rotation. */
  signingCertDigests: ReadonlySet<string>;
  /** base64url of SHA-256 of each trusted root's SubjectPublicKeyInfo: Google's (`GOOGLE_ROOT_KEYS`), a test's own in tests. */
  roots: ReadonlySet<string>;
}

export type KeyAttestRefusal =
  | "format"
  | "root-software"
  | "root-untrusted"
  | "shape"
  | "extension"
  | "chain"
  | "expired"
  | "status"
  | "revoked"
  | "level"
  | "origin"
  | "challenge"
  | "app"
  | "signer"
  | "boot";

export type KeyAttestCheck = { ok: true } | { ok: false; reason: KeyAttestRefusal };

/**
 * Real chains are 3 to 5 certificates of 0.5 to 1.4 KB; past 6 of 4 KB, or 16 KB of base64 (App Attest's cap), a request can't
 * make the reader work.
 */
const MAX_CERTS = 6;
const MAX_CERT_BYTES = 4_096;
const MAX_CHAIN_TEXT = 16_384;

/**
 * Google's `provisioningMethod()`: the certificate below the root names RKP's CA (5 certificates in all), or carries a factory
 * batch's serial number (4); anything else is no chain Google makes.
 */
function lengthOf(belowRoot: Certificate): 5 | 4 | null {
  const names = belowRoot.subjectAttributes;
  if (names.get(ATTRIBUTE.commonName) === "Droid CA2" && names.get(ATTRIBUTE.organization) === "Google LLC") return 5;
  return names.has(ATTRIBUTE.serialNumber) ? 4 : null;
}

/**
 * Whether `chain` (DER, leaf first, as `KeyStore.getCertificateChain` returns it) attests a key generated in secure hardware, by
 * this app, on a device with a locked bootloader and verified boot, over `challenge`, at `now`, with no certificate on `status`'s
 * list. A list older than `STATUS_OFF_MS`, or none, refuses every chain (`status`).
 */
export async function verifyKeyAttestation(
  platform: Platform,
  config: AndroidKeyConfig,
  status: StatusSource,
  input: { chain: Uint8Array[]; challenge: Uint8Array; now: number },
): Promise<KeyAttestCheck> {
  const refuse = (reason: KeyAttestRefusal): KeyAttestCheck => ({ ok: false, reason });
  const { chain, now } = input;
  if (chain.length < 3 || chain.length > MAX_CERTS || chain.some((der) => der.length > MAX_CERT_BYTES))
    return refuse("format");
  let certs: Certificate[];
  try {
    certs = chain.map(parseCertificate);
  } catch {
    return refuse("format");
  }
  const leaf = certs[0]!;
  const root = certs[certs.length - 1]!;
  const rootKey = await pinOf(platform, root.key.spki);
  if (!config.roots.has(rootKey)) return refuse(SOFTWARE_ROOT_KEYS.has(rootKey) ? "root-software" : "root-untrusted");
  const length = lengthOf(certs[certs.length - 2]!);
  if (certs.length !== length) return refuse("shape");
  // Only the leaf may carry the extension: one further up was added by whoever extended a genuine chain.
  if (
    !leaf.extensions.has(KEY_DESCRIPTION_OID) ||
    certs.slice(1).some((cert) => cert.extensions.has(KEY_DESCRIPTION_OID))
  )
    return refuse("extension");
  const signed = await Promise.all(
    certs.slice(0, -1).map((cert, index) => signedBy(platform, cert, certs[index + 1]!)),
  );
  if (signed.includes(false)) return refuse("chain");
  const factory = length === 4 && rootKey === GOOGLE_RSA_ROOT_KEY;
  for (const cert of certs.slice(1, -1)) {
    if (now < cert.notBefore || (!factory && now > cert.notAfter)) return refuse("expired");
  }
  const list = await status.current(now);
  if (!statusUsable(list, now)) return refuse("status");
  const serials = [...certs.slice(1).map((cert) => cert.serial), ...(GOOGLE_ROOT_SERIALS.get(rootKey) ?? [])];
  if (serials.some((serial) => list.revoked.has(serial))) return refuse("revoked");

  let description;
  try {
    description = parseKeyDescription(leaf.extensions.get(KEY_DESCRIPTION_OID)!);
  } catch {
    return refuse("extension");
  }
  const { attestationSecurityLevel: level, rootOfTrust, applicationId } = description;
  if (level === "software" || description.keyMintSecurityLevel !== level) return refuse("level");
  if (description.origin !== 0) return refuse("origin");
  if (!sameBytes(description.challenge, input.challenge)) return refuse("challenge");
  if (!applicationId?.packages.includes(config.packageName)) return refuse("app");
  if (!applicationId.signatureDigests.some((digest) => config.signingCertDigests.has(base64url(digest))))
    return refuse("signer");
  if (!rootOfTrust?.deviceLocked) return refuse("boot");
  const boot = rootOfTrust.verifiedBootState;
  if (
    boot !== "verified" &&
    !(boot === "self-signed" && SELF_SIGNED_BOOT_KEYS.has(base64url(rootOfTrust.verifiedBootKey.subarray(0, 12))))
  )
    return refuse("boot");
  return { ok: true };
}

/** The production check for `packageName` signed with one of `digests` (SHA-256 of a signing certificate): Google's roots. */
export const googleAndroidKey = (packageName: string, digests: readonly Uint8Array[]): AndroidKeyConfig => ({
  packageName,
  signingCertDigests: new Set(digests.map(base64url)),
  roots: GOOGLE_ROOT_KEYS,
});

/**
 * Kind `android-key` for both gates: the proof is `{chain}`, the certificates as standard base64 DER, leaf first; the app made the
 * key with `setAttestationChallenge(SHA-256(clientData))`.
 */
export function androidKeyAttester(platform: Platform, config: AndroidKeyConfig, status: StatusSource): Attester {
  return {
    kind: "android-key",
    async verify(proof, clientData, now) {
      const texts = proof.chain;
      const chain =
        Array.isArray(texts) && texts.length <= MAX_CERTS && texts.join("").length <= MAX_CHAIN_TEXT
          ? texts.map((text) => (typeof text === "string" ? fromBase64(text) : null))
          : [null];
      if (chain.includes(null)) return { ok: false, reason: UNREADABLE };
      const challenge = await platform.crypto.sha256(platform.utf8Encode(clientData));
      return verifyKeyAttestation(platform, config, status, { chain: chain as Uint8Array[], challenge, now });
    },
  };
}
