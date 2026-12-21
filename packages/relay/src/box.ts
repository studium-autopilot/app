/**
 * The one sealed layout every relay format uses, as the connector's blobs do: `0x01 ‖ IV(12) ‖ AES-256-GCM(key, plain, aad)`,
 * the tag's 16 bytes at the end. Each format brings its own key and associated data, which name the purpose and the place the
 * bytes belong to; an unknown first byte is a format this version can't read.
 */
import type { RelayPlatform } from "./platform";

export const BOX_VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Version byte, IV and tag: what sealing adds. */
export const BOX_OVERHEAD = 1 + IV_BYTES + TAG_BYTES;

export async function sealBox(
  platform: RelayPlatform,
  key: Uint8Array,
  plain: Uint8Array,
  aad: Uint8Array,
): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const sealed = await platform.crypto.aesGcmEncrypt(key, iv, plain, aad);
  const box = new Uint8Array(1 + IV_BYTES + sealed.length);
  box[0] = BOX_VERSION;
  box.set(iv, 1);
  box.set(sealed, 1 + IV_BYTES);
  return box;
}

/** Why sealed bytes didn't open: too short, a version this code doesn't know, or the tag didn't verify (key, place or bytes). */
export type BoxFailure = "format" | "version" | "auth";
export type BoxOpen = { kind: "ok"; plain: Uint8Array } | { kind: "failed"; reason: BoxFailure };

export async function openBox(
  platform: RelayPlatform,
  key: Uint8Array,
  box: Uint8Array,
  aad: Uint8Array,
): Promise<BoxOpen> {
  if (box.length < BOX_OVERHEAD) return { kind: "failed", reason: "format" };
  if (box[0] !== BOX_VERSION) return { kind: "failed", reason: "version" };
  const plain = await platform.crypto.aesGcmDecrypt(
    key,
    box.subarray(1, 1 + IV_BYTES),
    box.subarray(1 + IV_BYTES),
    aad,
  );
  return plain === null ? { kind: "failed", reason: "auth" } : { kind: "ok", plain };
}
