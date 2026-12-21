/**
 * What the server keeps beside a sealed deck so a send decides without opening it (K40): `HMAC-SHA256(K, "studium-autopilot deck
 * digest v1\n" ‖ JSON)` over the exact payload JSON that is sealed, which tells a resend of the same notes (`unchanged`), and the
 * title sealed under K, which `deck_waiting` names to the grant that sent it. Opening the deck to compare (AES-GCM, gunzip, JSON,
 * the strict reader) cost more than sealing a new one. Both are the server's alone: the app reads neither, and without K a dump
 * of D1 tells nothing from them but whether two digests are equal, and only one deck per link is ever stored.
 *
 * The title's layout is the deck's: version byte 1, 12-byte IV, ciphertext with tag, associated data
 * `studium-autopilot deck title v1\n<link id>\n<deck id>`, so a title can't be moved to another deck, nor open as a deck or a deck as it.
 */
import type { Platform } from "../crypto";
import type { SealPlatform } from "../snapshotBlob";

const VERSION = 1;
const IV_BYTES = 12;

const digestInput = (platform: Pick<Platform, "utf8Encode">, json: string) =>
  platform.utf8Encode(`studium-autopilot deck digest v${VERSION}\n${json}`);
const titleData = (platform: Pick<Platform, "utf8Encode">, linkId: string, deckId: string) =>
  platform.utf8Encode(`studium-autopilot deck title v${VERSION}\n${linkId}\n${deckId}`);

/** The digest of the payload JSON `packDeck` made, under K. */
export const deckDigest = (
  platform: Pick<Platform, "crypto" | "utf8Encode">,
  key: Uint8Array,
  json: string,
): Promise<Uint8Array> => platform.crypto.hmacSha256(key, digestInput(platform, json));

export const sameDigest = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((byte, at) => byte === b[at]);

export async function sealTitle(
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  deckId: string,
  title: string,
): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const sealed = await platform.crypto.aesGcmEncrypt(
    key,
    iv,
    platform.utf8Encode(title),
    titleData(platform, linkId, deckId),
  );
  const blob = new Uint8Array(1 + IV_BYTES + sealed.length);
  blob[0] = VERSION;
  blob.set(iv, 1);
  blob.set(sealed, 1 + IV_BYTES);
  return blob;
}

/** The title, or null when it doesn't open with K for this link and deck. */
export async function openTitle(
  platform: Pick<Platform, "crypto" | "utf8Encode" | "utf8Decode">,
  key: Uint8Array,
  linkId: string,
  deckId: string,
  blob: Uint8Array,
): Promise<string | null> {
  if (blob.length <= 1 + IV_BYTES || blob[0] !== VERSION) return null;
  const plain = await platform.crypto.aesGcmDecrypt(
    key,
    blob.subarray(1, 1 + IV_BYTES),
    blob.subarray(1 + IV_BYTES),
    titleData(platform, linkId, deckId),
  );
  if (plain === null) return null;
  try {
    return platform.utf8Decode(plain);
  } catch {
    return null;
  }
}
