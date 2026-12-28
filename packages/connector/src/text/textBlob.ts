/**
 * The document text at rest (docs/connector.md): one object per link, the text pack, made and sealed by the app.
 * Layout: a header (version byte, 16-byte pack id, the directory's length as 4 bytes big-endian), the sealed directory, then the
 * sealed parts and index shards back to back. Each sealed piece is `IV ‖ AES-256-GCM(K, gzip(JSON))` under the link's key K
 * itself (the app has AES but no HKDF), with `studium-autopilot text v1\n<link id>\n<pack id>\n<piece>` as associated data, so a
 * piece can't be moved to another link, another pack or another place in its own pack, and no snapshot, deck or plan change opens
 * as one. The server reads only the pieces a tool needs (a range of the object) and opens them with K unwrapped from the token.
 * The card pack (`cards/cardPack.ts`) is an object of its own in the same layout: its pieces have names of their own, so neither
 * pack's piece opens as the other's.
 */
import { base64url } from "../bytes";
import type { Platform } from "../crypto";
import type { OpenPlatform } from "../inbox/deckBlob";
import type { SealPlatform } from "../snapshotBlob";

export const TEXT_PACK_VERSION = 1;
export const PACK_ID_BYTES = 16;
/** Version byte, pack id and the directory's length. */
export const TEXT_HEADER_BYTES = 1 + PACK_ID_BYTES + 4;
const IV_BYTES = 12;
const TAG_BYTES = 16;
export const PIECE_OVERHEAD = IV_BYTES + TAG_BYTES;

/** The whole pack: 2,000 links at the cap, with a card pack each, fit R2's free 10 GB (docs/connector.md). */
export const MAX_TEXT_PACK_BYTES = 3_000_000;
/** The directory, sealed: about 1,000 documents. */
export const MAX_SEALED_DIRECTORY_BYTES = 65_536;
/** A part of a document's pages, sealed: one or two of them answer `read_document`. */
export const MAX_SEALED_PART_BYTES = 16_384;
/** A shard of the word index, sealed: a search opens at most `MAX_SHARDS_OPENED` of them. */
export const MAX_SEALED_SHARD_BYTES = 12_288;
/** What any piece may inflate to: far above what the app makes (about 4 : 1), so a piece past it isn't one of ours. */
export const MAX_PIECE_PLAIN_BYTES = 512 * 1024;

/** The place of a piece in the pack, named in its associated data. */
export type PieceName = "directory" | `part:${number}` | `shard:${number}` | "cards" | `cards:${number}`;

function associatedData(
  platform: Pick<Platform, "utf8Encode">,
  linkId: string,
  packId: Uint8Array,
  piece: PieceName,
): Uint8Array {
  return platform.utf8Encode(`studium-autopilot text v${TEXT_PACK_VERSION}\n${linkId}\n${base64url(packId)}\n${piece}`);
}

/** One piece's JSON, gzipped and sealed. */
export const sealPiece = (
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  packId: Uint8Array,
  piece: PieceName,
  value: unknown,
): Promise<Uint8Array> => sealPieceText(platform, key, linkId, packId, piece, JSON.stringify(value));

/** A piece whose JSON is text already. */
export async function sealPieceText(
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  packId: Uint8Array,
  piece: PieceName,
  json: string,
): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const packed = await platform.gzip(platform.utf8Encode(json));
  const sealed = await platform.crypto.aesGcmEncrypt(key, iv, packed, associatedData(platform, linkId, packId, piece));
  const blob = new Uint8Array(IV_BYTES + sealed.length);
  blob.set(iv);
  blob.set(sealed, IV_BYTES);
  return blob;
}

type PieceFailure = { kind: "undecryptable" } | { kind: "too-large" } | { kind: "invalid" };
export type PieceOpen = { kind: "ok"; value: unknown } | PieceFailure;

/** A piece opened and parsed; what it holds is checked by its reader. */
export async function openPiece(...args: Parameters<typeof openPieceText>): Promise<PieceOpen> {
  const opened = await openPieceText(...args);
  if (opened.kind !== "ok") return opened;
  try {
    return { kind: "ok", value: JSON.parse(opened.json) };
  } catch {
    return { kind: "invalid" };
  }
}

/** A piece opened, its JSON left as text, for a reader that checks its size before it parses. */
export async function openPieceText(
  platform: OpenPlatform,
  key: Uint8Array,
  linkId: string,
  packId: Uint8Array,
  piece: PieceName,
  blob: Uint8Array,
): Promise<{ kind: "ok"; json: string } | PieceFailure> {
  if (blob.length <= PIECE_OVERHEAD) return { kind: "undecryptable" };
  const plain = await platform.crypto.aesGcmDecrypt(
    key,
    blob.subarray(0, IV_BYTES),
    blob.subarray(IV_BYTES),
    associatedData(platform, linkId, packId, piece),
  );
  if (plain === null) return { kind: "undecryptable" };
  try {
    const packed = await platform.gunzip(plain, MAX_PIECE_PLAIN_BYTES);
    if (packed === null) return { kind: "too-large" };
    return { kind: "ok", json: platform.utf8Decode(packed) };
  } catch {
    return { kind: "invalid" };
  }
}

export interface TextHeader {
  packId: Uint8Array;
  directoryLength: number;
}

export function writeHeader(packId: Uint8Array, directoryLength: number): Uint8Array {
  const header = new Uint8Array(TEXT_HEADER_BYTES);
  header[0] = TEXT_PACK_VERSION;
  header.set(packId, 1);
  new DataView(header.buffer).setUint32(1 + PACK_ID_BYTES, directoryLength);
  return header;
}

/** The header of a pack's first bytes; null for another version or a directory longer than the cap. */
export function readHeader(bytes: Uint8Array): TextHeader | null {
  if (bytes.length < TEXT_HEADER_BYTES || bytes[0] !== TEXT_PACK_VERSION) return null;
  const directoryLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(1 + PACK_ID_BYTES);
  if (directoryLength <= PIECE_OVERHEAD || directoryLength > MAX_SEALED_DIRECTORY_BYTES) return null;
  return { packId: bytes.slice(1, 1 + PACK_ID_BYTES), directoryLength };
}
