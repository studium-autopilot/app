/**
 * A sent deck at rest: `AES-256-GCM(K, gzip(JSON))` under the link's key K itself (the app has AES but no HKDF), with
 * `studium-autopilot deck v1\n<link id>\n<deck id>` as associated data, so a deck can't be moved to another link or deck id and no
 * snapshot opens as a deck (its associated data is the link id and a version byte). Layout: version byte, 12-byte IV, ciphertext
 * with tag. The server seals with K unwrapped from the sending grant's token; the app opens with its own K (U2.2). At most
 * `MAX_SEALED_DECK_BYTES` sealed: what one waiting deck may take in D1 (docs/connector.md › Limits).
 */
import type { Platform } from "../crypto";
import {
  BLOB_OVERHEAD,
  openGzipBlob,
  packJson,
  sealGzipBlob,
  type OpenPlatform,
  type SealPlatform,
} from "../snapshotBlob";
import { readDeckPayload, type DeckPayload } from "./deckPayload";

export type { OpenPlatform } from "../snapshotBlob";

export const DECK_BLOB_VERSION = 1;
/** Version byte, IV and tag: what sealing adds to the gzipped JSON. */
export const DECK_OVERHEAD = BLOB_OVERHEAD;
/** 8 KiB: a vocabulary deck of 400 lines and 16,000 bytes seals to about 6 KB. */
export const MAX_SEALED_DECK_BYTES = 8_192;
/** Far above what 16,000 bytes of card text become as JSON; a blob that inflates past it is not a deck. */
const MAX_PLAIN_BYTES = 256 * 1024;

const associatedData = (platform: Pick<Platform, "utf8Encode">, linkId: string, deckId: string) =>
  platform.utf8Encode(`studium-autopilot deck v${DECK_BLOB_VERSION}\n${linkId}\n${deckId}`);

/** The payload's JSON and its gzip: the JSON tells two decks apart, the gzip's length what sealing it will take. */
export const packDeck = (platform: Pick<Platform, "gzip" | "utf8Encode">, payload: DeckPayload) =>
  packJson(platform, payload);

export const sealPacked = (
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  deckId: string,
  packed: Uint8Array,
) => sealGzipBlob(platform, key, DECK_BLOB_VERSION, packed, associatedData(platform, linkId, deckId));

/** For the app's web stand-in and tests: the server seals with `packDeck` and `sealPacked`. */
export async function sealDeck(
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  deckId: string,
  payload: DeckPayload,
): Promise<Uint8Array> {
  return sealPacked(platform, key, linkId, deckId, (await packDeck(platform, payload)).packed);
}

export type DeckOpen =
  | { kind: "ok"; deck: DeckPayload }
  | { kind: "undecryptable" }
  | { kind: "too-large" }
  | { kind: "invalid" };

export async function openDeck(
  platform: OpenPlatform,
  key: Uint8Array,
  linkId: string,
  deckId: string,
  blob: Uint8Array,
): Promise<DeckOpen> {
  const opened = await openGzipBlob(platform, key, blob, () => associatedData(platform, linkId, deckId), {
    version: DECK_BLOB_VERSION,
    maxPlainBytes: MAX_PLAIN_BYTES,
  });
  if (opened.kind !== "ok") return opened;
  const deck = readDeckPayload(opened.json);
  return deck === null ? { kind: "invalid" } : { kind: "ok", deck };
}
