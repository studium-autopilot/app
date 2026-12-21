/**
 * A small JSON value sealed under the link's key K, without gzip (it is a few hundred bytes): version byte ‖ 12-byte IV ‖
 * AES-256-GCM(K, JSON) with its tag, under associated data that names the value's kind, link and place. A file request
 * (`requestBlob.ts`) and a device's push address (`pushTarget.ts`) are sealed so; neither opens as the other, nor as a snapshot,
 * deck, plan change or text pack, whose associated data differ.
 */
import type { ConnectorCrypto, Platform } from "../crypto";

const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Version byte, IV and tag: what sealing adds to the JSON. */
export const SEALED_JSON_OVERHEAD = 1 + IV_BYTES + TAG_BYTES;

/** What sealing needs: AES-GCM and random bytes (the app's expo-crypto has both), and UTF-8. */
export type JsonSealPlatform = Pick<Platform, "utf8Encode"> & {
  crypto: Pick<ConnectorCrypto, "randomBytes" | "aesGcmEncrypt">;
};
/** What opening needs. */
export type JsonOpenPlatform = Pick<Platform, "utf8Encode" | "utf8Decode"> & {
  crypto: Pick<ConnectorCrypto, "aesGcmDecrypt">;
};

export async function sealJson(
  platform: JsonSealPlatform,
  key: Uint8Array,
  version: number,
  associated: string,
  value: unknown,
): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const sealed = await platform.crypto.aesGcmEncrypt(
    key,
    iv,
    platform.utf8Encode(JSON.stringify(value)),
    platform.utf8Encode(associated),
  );
  const blob = new Uint8Array(1 + IV_BYTES + sealed.length);
  blob[0] = version;
  blob.set(iv, 1);
  blob.set(sealed, 1 + IV_BYTES);
  return blob;
}

export type JsonOpen = { kind: "ok"; value: unknown } | { kind: "undecryptable" } | { kind: "invalid" };

/** The value, as JSON parses it; what it holds is up to its reader. A blob longer than `maxBytes` isn't one of ours. */
export async function openJson(
  platform: JsonOpenPlatform,
  key: Uint8Array,
  version: number,
  associated: string,
  blob: Uint8Array,
  maxBytes: number,
): Promise<JsonOpen> {
  if (blob.length <= SEALED_JSON_OVERHEAD || blob.length > maxBytes || blob[0] !== version)
    return { kind: "undecryptable" };
  const plain = await platform.crypto.aesGcmDecrypt(
    key,
    blob.subarray(1, 1 + IV_BYTES),
    blob.subarray(1 + IV_BYTES),
    platform.utf8Encode(associated),
  );
  if (plain === null) return { kind: "undecryptable" };
  try {
    return { kind: "ok", value: JSON.parse(platform.utf8Decode(plain)) };
  } catch {
    return { kind: "invalid" };
  }
}
