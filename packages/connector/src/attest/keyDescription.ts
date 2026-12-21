/**
 * Android's key attestation extension (OID 1.3.6.1.4.1.11129.2.1.17), as source.android.com › Key and ID attestation › Schema
 * lists it (versions 1 to 500, "Last updated 2026-12-03", read 04.12.2026): only the fields the gate decides on. Two real-device
 * quirks Google's own verifier (github.com/android/keyattestation) tolerates are tolerated here too: AuthorizationList tags out of
 * ascending order, and `deviceLocked` written as 0x01, not DER's 0xFF (its testdata/invalid/ chains, which end at Google's root).
 */
import { children, contextNumber, expect, readWhole, smallInt, TAG, type Tlv } from "./der";

export const KEY_DESCRIPTION_OID = "1.3.6.1.4.1.11129.2.1.17";

export type SecurityLevel = "software" | "tee" | "strongbox";
export type BootState = "verified" | "self-signed" | "unverified" | "failed";

export interface RootOfTrust {
  verifiedBootKey: Uint8Array;
  deviceLocked: boolean;
  verifiedBootState: BootState;
}

export interface AttestationApplicationId {
  packages: string[];
  /** SHA-256 of each signing certificate of the app. */
  signatureDigests: Uint8Array[];
}

export interface KeyDescription {
  attestationSecurityLevel: SecurityLevel;
  keyMintSecurityLevel: SecurityLevel;
  challenge: Uint8Array;
  /** From hardwareEnforced only: a rootOfTrust in softwareEnforced proves nothing. */
  rootOfTrust: RootOfTrust | null;
  /** From softwareEnforced (keystore2 fills it in from the package manager), or hardwareEnforced where a device puts it. */
  applicationId: AttestationApplicationId | null;
  /** origin `[702]` in hardwareEnforced: 0 is GENERATED inside the secure hardware. */
  origin: number | null;
}

const LEVELS: Record<number, SecurityLevel> = { 0: "software", 1: "tee", 2: "strongbox" };
const BOOT: Record<number, BootState> = { 0: "verified", 1: "self-signed", 2: "unverified", 3: "failed" };
const TAGS = { origin: 702, rootOfTrust: 704, applicationId: 709 } as const;

function levelOf(element: Tlv | undefined): SecurityLevel {
  const level = LEVELS[smallInt(element, TAG.enumerated)];
  if (!level) throw new Error("key description");
  return level;
}

/** The AuthorizationList's `[n] EXPLICIT` items by tag number, in any order; a repeated tag is refused. */
function authorizations(list: Tlv | undefined): Map<number, Tlv> {
  const out = new Map<number, Tlv>();
  for (const item of children(expect(list, TAG.sequence))) {
    const number = contextNumber(item.tag);
    if (number === null || out.has(number)) throw new Error("key description");
    const [inner, extra] = children(item);
    if (!inner || extra) throw new Error("key description");
    out.set(number, inner);
  }
  return out;
}

function rootOfTrustOf(element: Tlv | undefined): RootOfTrust | null {
  if (!element) return null;
  const [key, locked, state] = children(expect(element, TAG.sequence));
  const verifiedBootState = BOOT[smallInt(state, TAG.enumerated)];
  const lockedBytes = expect(locked, TAG.boolean).value;
  if (!verifiedBootState || lockedBytes.length !== 1) throw new Error("key description");
  // Any nonzero octet is true, as BER reads it.
  return { verifiedBootKey: expect(key, TAG.octetString).value, deviceLocked: lockedBytes[0] !== 0, verifiedBootState };
}

function applicationIdOf(element: Tlv | undefined): AttestationApplicationId | null {
  if (!element) return null;
  const [packageSet, digestSet] = children(expect(readWhole(expect(element, TAG.octetString).value), TAG.sequence));
  // The verifier caps a certificate at 4 KB, which bounds these lists too.
  const digests = children(expect(digestSet, TAG.set));
  const packages = children(expect(packageSet, TAG.set)).map((info) => {
    const [name, version] = children(expect(info, TAG.sequence));
    smallInt(version);
    return String.fromCharCode(...expect(name, TAG.octetString).value);
  });
  return { packages, signatureDigests: digests.map((digest) => expect(digest, TAG.octetString).value) };
}

/** The extension's value (the OCTET STRING's contents); throws on anything this reader doesn't accept. */
export function parseKeyDescription(value: Uint8Array): KeyDescription {
  const [version, attestationLevel, , keyMintLevel, challenge, , softwareEnforced, hardwareEnforced] = children(
    expect(readWhole(value), TAG.sequence),
  );
  smallInt(version);
  const software = authorizations(softwareEnforced);
  const hardware = authorizations(hardwareEnforced);
  const origin = hardware.get(TAGS.origin);
  return {
    attestationSecurityLevel: levelOf(attestationLevel),
    keyMintSecurityLevel: levelOf(keyMintLevel),
    challenge: expect(challenge, TAG.octetString).value,
    rootOfTrust: rootOfTrustOf(hardware.get(TAGS.rootOfTrust)),
    applicationId: applicationIdOf(software.get(TAGS.applicationId) ?? hardware.get(TAGS.applicationId)),
    origin: origin ? smallInt(origin) : null,
  };
}
