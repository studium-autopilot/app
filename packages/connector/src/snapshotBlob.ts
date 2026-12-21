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
export type SealPlatform = Pick<Platform, "gzip" | "utf8Encode"> & {
  crypto: Pick<ConnectorCrypto, "randomBytes" | "aesGcmEncrypt">;
};

/** What opening needs: the app passes AES-GCM from expo-crypto and gunzip from fflate. */
export type OpenPlatform = Pick<Platform, "gunzip" | "utf8Decode" | "utf8Encode"> & {
  crypto: Pick<ConnectorCrypto, "aesGcmDecrypt">;
};

const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Version byte, IV and tag: what sealing adds to a gzipped JSON payload. */
export const BLOB_OVERHEAD = 1 + IV_BYTES + TAG_BYTES;
/** Thirteen times the plan's worst case of 150 KB of JSON; far below a Worker's 128 MB. */
export const MAX_PLAIN_BYTES = 2 * 1024 * 1024;

export async function packJson(
  platform: Pick<Platform, "gzip" | "utf8Encode">,
  value: unknown,
): Promise<{ json: string; packed: Uint8Array }> {
  const json = JSON.stringify(value);
  return { json, packed: await platform.gzip(platform.utf8Encode(json)) };
}

export async function sealGzipBlob(
  platform: SealPlatform,
  key: Uint8Array,
  version: number,
  packed: Uint8Array,
  aad: Uint8Array,
): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const sealed = await platform.crypto.aesGcmEncrypt(key, iv, packed, aad);
  const blob = new Uint8Array(1 + IV_BYTES + sealed.length);
  blob[0] = version;
  blob.set(iv, 1);
  blob.set(sealed, 1 + IV_BYTES);
  return blob;
}

export type GzipBlobOpen =
  | { kind: "ok"; json: unknown }
  | { kind: "undecryptable" }
  | { kind: "too-large" }
  | { kind: "invalid" };

export async function openGzipBlob(
  platform: OpenPlatform,
  key: Uint8Array,
  blob: Uint8Array,
  aad: (version: number) => Uint8Array,
  opts: { version?: number; minBytes?: number; maxBlobBytes?: number; maxPlainBytes: number },
): Promise<GzipBlobOpen> {
  const minBytes = opts.minBytes ?? BLOB_OVERHEAD;
  if (blob.length <= minBytes || (opts.maxBlobBytes !== undefined && blob.length > opts.maxBlobBytes))
    return { kind: "undecryptable" };
  const version = blob[0] as number;
  if (opts.version !== undefined && version !== opts.version) return { kind: "undecryptable" };
  const plain = await platform.crypto.aesGcmDecrypt(
    key,
    blob.subarray(1, 1 + IV_BYTES),
    blob.subarray(1 + IV_BYTES),
    aad(version),
  );
  if (plain === null) return { kind: "undecryptable" };
  try {
    const packed = await platform.gunzip(plain, opts.maxPlainBytes);
    if (packed === null) return { kind: "too-large" };
    return { kind: "ok", json: JSON.parse(platform.utf8Decode(packed)) };
  } catch {
    return { kind: "invalid" };
  }
}

function associatedData(platform: Pick<Platform, "utf8Encode">, linkId: string, version: number): Uint8Array {
  const id = platform.utf8Encode(linkId);
  const aad = new Uint8Array(id.length + 1);
  aad.set(id);
  aad[id.length] = version;
  return aad;
}

export async function sealSnapshot(
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  snapshot: AgentSnapshot,
): Promise<Uint8Array> {
  const { packed } = await packJson(platform, snapshot);
  return sealGzipBlob(platform, key, snapshot.v, packed, associatedData(platform, linkId, snapshot.v));
}

export type SnapshotOpen = AgentSnapshotRead | { kind: "undecryptable" } | { kind: "too-large" };

export async function openSnapshot(
  platform: Platform,
  key: Uint8Array,
  linkId: string,
  blob: Uint8Array,
): Promise<SnapshotOpen> {
  const opened = await openGzipBlob(platform, key, blob, (version) => associatedData(platform, linkId, version), {
    minBytes: 1 + IV_BYTES,
    maxPlainBytes: MAX_PLAIN_BYTES,
  });
  if (opened.kind === "invalid") return { kind: "invalid", path: "" };
  return opened.kind === "ok" ? parseAgentSnapshot(opened.json) : opened;
}
