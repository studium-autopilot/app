/**
 * A file the student's device sends for `get_document` (docs/connector.md › Files), sealed so the Worker spends little CPU on it:
 * the file's bytes as standard base64 in chunks, each sealed under the link's key K, so the Worker opens each chunk and hands its
 * text on as it is, between the answer's JSON before and after it, and never builds one large string. Layout:
 *
 *     version byte ‖ u32 length ‖ sealed description ‖ (u32 length ‖ sealed chunk)…
 *
 * lengths big-endian. Each sealed piece is a 12-byte IV ‖ AES-256-GCM(K, plaintext) with its tag, under K itself (the app has AES
 * but no HKDF), with `studium-autopilot file v1\n<link id>\n<request id>\n<piece>` as associated data, where the piece is `about`
 * for the description and `chunk:<index>:<more|last>` for a chunk. So no piece opens for another link, request or place, or as
 * another kind of blob; a chunk moved, dropped or put in another order fails at its index, and a file cut after a chunk fails
 * because its last piece wasn't sealed as the last. The description (JSON) names the file, its type, its size and its pages, and
 * the chunks' base64 must be exactly that size's and hold nothing a JSON string can't hold raw: the answer carries them unescaped
 * inside one (`mcp/protocol.ts`). What the device may send is checked here; that its base64 decodes, and that a file holds what
 * its type says, is the assistant's to find out.
 */
import { base64Ascii } from "../bytes";
import type { ConnectorCrypto, Platform } from "../crypto";

export const FILE_BLOB_VERSION = 1;
/** A file (or the pages of one an assistant asked for) is at most 5 MB before base64: Claude read 5 MB, and refuses 16 MB. */
export const MAX_FILE_BYTES = 5_000_000;
/** What the device puts in a chunk: a multiple of 3, so no chunk but the last carries padding and the chunks join into one base64. */
export const CHUNK_FILE_BYTES = 786_432;
/** A chunk's base64 at most: one of `CHUNK_FILE_BYTES`. */
export const MAX_CHUNK_TEXT = 1_048_576;
/** Chunks in a file at most: room for a device that seals smaller ones (a Notification Service Extension's memory). */
export const MAX_CHUNKS = 64;
export const MAX_FILE_NAME = 300;
export const MAX_FILE_PAGES = 9_999;
/** What an assistant can read from a file: a PDF, or a picture. */
export const FILE_TYPES = ["application/pdf", "image/png", "image/jpeg"] as const;
export type FileType = (typeof FILE_TYPES)[number];

const IV_BYTES = 12;
const TAG_BYTES = 16;
const LENGTH_BYTES = 4;
const PIECE_OVERHEAD = IV_BYTES + TAG_BYTES;
/** The description's JSON at most: a name of 300 characters, escaped, and the numbers. */
const MAX_ABOUT_JSON = 2_048;

/** The base64 of `bytes` bytes, with its padding. */
export const base64Length = (bytes: number): number => Math.ceil(bytes / 3) * 4;

const ONES = 0x01010101;
const HIGH = 0x80808080;

/**
 * Whether `text` (whole groups of four bytes) holds only what a JSON string holds raw: no byte below 0x20, no quote, no backslash,
 * nothing past ASCII. Four bytes at a time, each test setting a lane's high bit where it finds one: a 5 MB file's base64 in about
 * 4.5 ms on an ARM core where a check of base64's alphabet took 10 (`file.bench.ts`), and those bytes are what could break the
 * answer's JSON or end its string early.
 */
export function holdsInJson(text: Uint8Array): boolean {
  if (text.length % 4 !== 0) return false;
  const own = text.byteOffset % 4 === 0 ? text : text.slice();
  const words = new Uint32Array(own.buffer, own.byteOffset, own.length >>> 2);
  let found = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i] as number;
    const quote = word ^ 0x22222222;
    const backslash = word ^ 0x5c5c5c5c;
    found |= word | ((word - 0x20202020) & ~word) | ((quote - ONES) & ~quote) | ((backslash - ONES) & ~backslash);
  }
  return (found & HIGH) === 0;
}

/** The sealed file at its largest: what `PUT /v1/files/<id>` takes, and the most R2 keeps of one. */
export const MAX_SEALED_FILE_BYTES =
  1 +
  LENGTH_BYTES +
  MAX_ABOUT_JSON +
  PIECE_OVERHEAD +
  MAX_CHUNKS * (LENGTH_BYTES + PIECE_OVERHEAD) +
  base64Length(MAX_FILE_BYTES);
/** The smallest that can be one: the version byte, a description and one chunk of one character group. */
export const MIN_SEALED_FILE_BYTES = 1 + 2 * (LENGTH_BYTES + PIECE_OVERHEAD) + 4 + 4;

/** What the device says of the file it sends. */
export interface FileAbout {
  /** The document's title, as the student's folder names the file. */
  name: string;
  type: FileType;
  /** The file's size before base64. */
  bytes: number;
  /** The pages the file holds; null for a picture. */
  pages: number | null;
}

/** What sealing needs: AES-GCM and random bytes, which the app's expo-crypto has, and UTF-8. */
export type FileSealPlatform = Pick<Platform, "utf8Encode"> & {
  crypto: Pick<ConnectorCrypto, "randomBytes" | "aesGcmEncrypt">;
};
/** What opening needs. */
export type FileOpenPlatform = Pick<Platform, "utf8Encode" | "utf8Decode"> & {
  crypto: Pick<ConnectorCrypto, "aesGcmDecrypt">;
};

type Piece = "about" | `chunk:${number}:${"more" | "last"}`;

const associatedData = (platform: Pick<Platform, "utf8Encode">, linkId: string, requestId: string, piece: Piece) =>
  platform.utf8Encode(`studium-autopilot file v${FILE_BLOB_VERSION}\n${linkId}\n${requestId}\n${piece}`);

const isCount = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max;

/** The description as JSON holds it, or null when it isn't one. */
export function readFileAbout(value: unknown): FileAbout | null {
  if (typeof value !== "object" || value === null) return null;
  const { name, type, bytes, pages } = value as Record<string, unknown>;
  if (typeof name !== "string" || name.trim() === "" || name.length > MAX_FILE_NAME) return null;
  if (!(FILE_TYPES as readonly unknown[]).includes(type) || !isCount(bytes, MAX_FILE_BYTES)) return null;
  if (pages !== null && !isCount(pages, MAX_FILE_PAGES)) return null;
  return { name, type: type as FileType, bytes, pages };
}

async function sealPiece(
  platform: FileSealPlatform,
  key: Uint8Array,
  linkId: string,
  requestId: string,
  piece: Piece,
  plain: Uint8Array,
): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const sealed = await platform.crypto.aesGcmEncrypt(
    key,
    iv,
    plain,
    associatedData(platform, linkId, requestId, piece),
  );
  const out = new Uint8Array(LENGTH_BYTES + IV_BYTES + sealed.length);
  new DataView(out.buffer).setUint32(0, IV_BYTES + sealed.length);
  out.set(iv, LENGTH_BYTES);
  out.set(sealed, LENGTH_BYTES + IV_BYTES);
  return out;
}

/**
 * The device's side: `file` (exactly `about.bytes`) sealed for the link's request. `chunkBytes`, a multiple of 3, is what each
 * chunk holds of the file; a smaller one keeps less in memory at once.
 */
export async function sealFile(
  platform: FileSealPlatform,
  key: Uint8Array,
  linkId: string,
  requestId: string,
  about: FileAbout,
  file: Uint8Array,
  chunkBytes = CHUNK_FILE_BYTES,
): Promise<Uint8Array> {
  if (readFileAbout(about) === null || file.length !== about.bytes)
    throw new Error("The description doesn't fit the file.");
  if (
    !Number.isInteger(chunkBytes) ||
    chunkBytes <= 0 ||
    chunkBytes % 3 !== 0 ||
    base64Length(chunkBytes) > MAX_CHUNK_TEXT
  )
    throw new Error("A chunk holds a multiple of 3 bytes, at most 786,432.");
  const count = Math.ceil(file.length / chunkBytes);
  if (count > MAX_CHUNKS) throw new Error(`At most ${MAX_CHUNKS} chunks.`);
  const json = platform.utf8Encode(
    JSON.stringify({ name: about.name, type: about.type, bytes: about.bytes, pages: about.pages }),
  );
  if (json.length > MAX_ABOUT_JSON) throw new Error("The description is too long.");
  const pieces = [await sealPiece(platform, key, linkId, requestId, "about", json)];
  for (let index = 0; index < count; index++) {
    const text = base64Ascii(file.subarray(index * chunkBytes, (index + 1) * chunkBytes));
    pieces.push(
      await sealPiece(
        platform,
        key,
        linkId,
        requestId,
        `chunk:${index}:${index === count - 1 ? "last" : "more"}`,
        text,
      ),
    );
  }
  const out = new Uint8Array(1 + pieces.reduce((total, piece) => total + piece.length, 0));
  out[0] = FILE_BLOB_VERSION;
  let at = 1;
  for (const piece of pieces) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}

/**
 * The opened file: the description and the chunks' base64 as ASCII bytes, which join into the file's base64 (`length` bytes of
 * it). `undecryptable`: a piece doesn't open under K for this link, request and place; `invalid`: the layout, the description or
 * the chunks' sizes aren't a file's.
 */
export type FileOpen =
  | { kind: "ok"; about: FileAbout; chunks: Uint8Array[]; length: number }
  | { kind: "undecryptable" }
  | { kind: "invalid" };

/** The place of the piece at `at`, or null when the bytes there can't be one of at most `max` plaintext bytes. */
function pieceAt(blob: Uint8Array, at: number, max: number): { start: number; end: number } | null {
  if (at + LENGTH_BYTES > blob.length) return null;
  const length = new DataView(blob.buffer, blob.byteOffset + at, LENGTH_BYTES).getUint32(0);
  const start = at + LENGTH_BYTES;
  if (length <= PIECE_OVERHEAD || length > max + PIECE_OVERHEAD || start + length > blob.length) return null;
  return { start, end: start + length };
}

const openPiece = (
  platform: FileOpenPlatform,
  key: Uint8Array,
  linkId: string,
  requestId: string,
  piece: Piece,
  sealed: Uint8Array,
) =>
  platform.crypto.aesGcmDecrypt(
    key,
    sealed.subarray(0, IV_BYTES),
    sealed.subarray(IV_BYTES),
    associatedData(platform, linkId, requestId, piece),
  );

/** The server's side: the file the device stored for the link's request, opened piece by piece. */
export async function openFile(
  platform: FileOpenPlatform,
  key: Uint8Array,
  linkId: string,
  requestId: string,
  blob: Uint8Array,
): Promise<FileOpen> {
  if (blob.length < MIN_SEALED_FILE_BYTES || blob.length > MAX_SEALED_FILE_BYTES || blob[0] !== FILE_BLOB_VERSION)
    return { kind: "invalid" };
  const head = pieceAt(blob, 1, MAX_ABOUT_JSON);
  if (head === null) return { kind: "invalid" };
  const json = await openPiece(platform, key, linkId, requestId, "about", blob.subarray(head.start, head.end));
  if (json === null) return { kind: "undecryptable" };
  let about: FileAbout | null;
  try {
    about = readFileAbout(JSON.parse(platform.utf8Decode(json)));
  } catch {
    about = null;
  }
  if (about === null) return { kind: "invalid" };
  const expected = base64Length(about.bytes);
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (let at = head.end; at < blob.length;) {
    const place = pieceAt(blob, at, MAX_CHUNK_TEXT);
    if (place === null || chunks.length === MAX_CHUNKS) return { kind: "invalid" };
    const piece: Piece = `chunk:${chunks.length}:${place.end === blob.length ? "last" : "more"}`;
    const text = await openPiece(platform, key, linkId, requestId, piece, blob.subarray(place.start, place.end));
    if (text === null) return { kind: "undecryptable" };
    length += text.length;
    if (text.length % 4 !== 0 || length > expected || !holdsInJson(text)) return { kind: "invalid" };
    chunks.push(text);
    at = place.end;
  }
  return chunks.length > 0 && length === expected ? { kind: "ok", about, chunks, length } : { kind: "invalid" };
}
