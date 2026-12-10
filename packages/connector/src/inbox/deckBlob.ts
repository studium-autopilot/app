/**
 * A sent deck at rest: `AES-256-GCM(K, gzip(JSON))` under the link's key K itself (the app has AES but no HKDF), with
 * `studium-autopilot deck v1\n<link id>\n<deck id>` as associated data, so a deck can't be moved to another link or deck id and no
 * snapshot opens as a deck (its associated data is the link id and a version byte). Layout: version byte, 12-byte IV, ciphertext
 * with tag. The server seals with K unwrapped from the sending grant's token; the app opens with its own K (U2.2). At most
 * `MAX_SEALED_DECK_BYTES` sealed: what one waiting deck may take in D1 (docs/connector.md › Limits).
 */
import type { ConnectorCrypto, Platform } from "../crypto";
import type { SealPlatform } from "../snapshotBlob";
import { readDeckPayload, type DeckPayload } from "./deckPayload";

export const DECK_BLOB_VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Version byte, IV and tag: what sealing adds to the gzipped JSON. */
export const DECK_OVERHEAD = 1 + IV_BYTES + TAG_BYTES;
/** 8 KiB: a vocabulary deck of 400 lines and 16,000 bytes seals to about 6 KB. */
export const MAX_SEALED_DECK_BYTES = 8_192;
/** Far above what 16,000 bytes of card text become as JSON; a blob that inflates past it is not a deck. */
const MAX_PLAIN_BYTES = 256 * 1024;

/** What opening needs: the app passes AES-GCM from expo-crypto and gunzip from fflate. */
export type OpenPlatform = Pick<Platform, "gunzip" | "utf8Decode" | "utf8Encode"> & { crypto: Pick<ConnectorCrypto, "aesGcmDecrypt"> };

const associatedData = (platform: Pick<Platform, "utf8Encode">, linkId: string, deckId: string) =>
  platform.utf8Encode(`studium-autopilot deck v${DECK_BLOB_VERSION}\n${linkId}\n${deckId}`);

/** The payload's JSON and its gzip: the JSON tells two decks apart, the gzip's length what sealing it will take. */
export async function packDeck(platform: Pick<Platform, "gzip" | "utf8Encode">, payload: DeckPayload): Promise<{ json: string; packed: Uint8Array }> {
  const json = JSON.stringify(payload);
  return { json, packed: await platform.gzip(platform.utf8Encode(json)) };
}

export async function sealPacked(platform: SealPlatform, key: Uint8Array, linkId: string, deckId: string, packed: Uint8Array): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const sealed = await platform.crypto.aesGcmEncrypt(key, iv, packed, associatedData(platform, linkId, deckId));
  const blob = new Uint8Array(1 + IV_BYTES + sealed.length);
  blob[0] = DECK_BLOB_VERSION;
  blob.set(iv, 1);
  blob.set(sealed, 1 + IV_BYTES);
  return blob;
}

/** For the app's web stand-in and tests: the server seals with `packDeck` and `sealPacked`. */
export async function sealDeck(platform: SealPlatform, key: Uint8Array, linkId: string, deckId: string, payload: DeckPayload): Promise<Uint8Array> {
  return sealPacked(platform, key, linkId, deckId, (await packDeck(platform, payload)).packed);
}

export type DeckOpen = { kind: "ok"; deck: DeckPayload } | { kind: "undecryptable" } | { kind: "too-large" } | { kind: "invalid" };

export async function openDeck(platform: OpenPlatform, key: Uint8Array, linkId: string, deckId: string, blob: Uint8Array): Promise<DeckOpen> {
  if (blob.length <= DECK_OVERHEAD || blob[0] !== DECK_BLOB_VERSION) return { kind: "undecryptable" };
  const plain = await platform.crypto.aesGcmDecrypt(key, blob.subarray(1, 1 + IV_BYTES), blob.subarray(1 + IV_BYTES), associatedData(platform, linkId, deckId));
  if (plain === null) return { kind: "undecryptable" };
  let json: unknown;
  try {
    const packed = await platform.gunzip(plain, MAX_PLAIN_BYTES);
    if (packed === null) return { kind: "too-large" };
    json = JSON.parse(platform.utf8Decode(packed));
  } catch {
    return { kind: "invalid" };
  }
  const deck = readDeckPayload(json);
  return deck === null ? { kind: "invalid" } : { kind: "ok", deck };
}
