/**
 * The snapshot at rest: `AES-256-GCM(K, gzip(JSON))` with the link id and the contract version as associated data, so a blob
 * can't be moved to another link or read as another version. Layout: version byte, 12-byte IV, ciphertext with tag. The device
 * seals with the link's key K; the server opens with K unwrapped from a live token, per request. The device that seals may be
 * an attacker's own, so the server inflates at most 2 MB: past that the snapshot can't be read, and a few kilobytes that inflate
 * to hundreds of megabytes cost no more than that on every call.
 */
import { parseAgentSnapshot, type AgentSnapshot, type AgentSnapshotRead } from "@studium-autopilot/core";
import type { ConnectorCrypto, Platform } from "./crypto";

/** What sealing needs: the app has no gunzip and no HMAC to give, so it passes only these. */
export type SealPlatform = Pick<Platform, "gzip" | "utf8Encode"> & { crypto: Pick<ConnectorCrypto, "randomBytes" | "aesGcmEncrypt"> };

const IV_BYTES = 12;
/** Thirteen times the plan's worst case of 150 KB of JSON; far below a Worker's 128 MB. */
export const MAX_PLAIN_BYTES = 2 * 1024 * 1024;

function associatedData(platform: Pick<Platform, "utf8Encode">, linkId: string, version: number): Uint8Array {
  const id = platform.utf8Encode(linkId);
  const aad = new Uint8Array(id.length + 1);
  aad.set(id);
  aad[id.length] = version;
  return aad;
}

export async function sealSnapshot(platform: SealPlatform, key: Uint8Array, linkId: string, snapshot: AgentSnapshot): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const packed = await platform.gzip(platform.utf8Encode(JSON.stringify(snapshot)));
  const sealed = await platform.crypto.aesGcmEncrypt(key, iv, packed, associatedData(platform, linkId, snapshot.v));
  const blob = new Uint8Array(1 + IV_BYTES + sealed.length);
  blob[0] = snapshot.v;
  blob.set(iv, 1);
  blob.set(sealed, 1 + IV_BYTES);
  return blob;
}

export type SnapshotOpen = AgentSnapshotRead | { kind: "undecryptable" } | { kind: "too-large" };

export async function openSnapshot(platform: Platform, key: Uint8Array, linkId: string, blob: Uint8Array): Promise<SnapshotOpen> {
  if (blob.length <= 1 + IV_BYTES) return { kind: "undecryptable" };
  const version = blob[0] as number;
  const plain = await platform.crypto.aesGcmDecrypt(key, blob.subarray(1, 1 + IV_BYTES), blob.subarray(1 + IV_BYTES), associatedData(platform, linkId, version));
  if (plain === null) return { kind: "undecryptable" };
  let json: unknown;
  try {
    const packed = await platform.gunzip(plain, MAX_PLAIN_BYTES);
    if (packed === null) return { kind: "too-large" };
    json = JSON.parse(platform.utf8Decode(packed));
  } catch {
    return { kind: "invalid", path: "" };
  }
  return parseAgentSnapshot(json);
}
