/**
 * A sealed file's gzip, opened to one verdict on every device. The walk of its deflate stops a bomb at `maxBytes` before the
 * platform's gunzip runs, which only inflates (capped at `maxBytes` too); what counts as gzip the package decides itself, because the devices' inflaters disagree: fflate (iOS,
 * Android) checks no trailer and reads on across members, zlib (WebCrypto's platform) refuses both. Accepted is exactly one gzip
 * member (RFC 1952) as our senders make it: ID1 ID2, method 8 and no header flag (fflate's `gzipSync` and `CompressionStream`
 * set none), its deflate ending right before the 8-byte trailer (`deflate.ts`), nothing after the trailer, and the trailer's
 * CRC-32 and length matching what was inflated. A second member, trailing bytes (a copy of the trailer too) and a cut all
 * leave the deflate's end somewhere else.
 */
import { crc32 } from "./crc32";
import { deflateEnd, TOO_LARGE } from "./deflate";
import type { RelayPlatform } from "./platform";

const HEADER_BYTES = 10;
const TRAILER_BYTES = 8;

/**
 * The trailer's CRC-32 and length when `bytes` are one gzip member as above, else null; `TOO_LARGE` when its output would pass
 * `maxBytes`, found by the walk before the platform inflates anything.
 */
function trailerOf(bytes: Uint8Array, maxBytes: number): { crc: number; size: number } | null | typeof TOO_LARGE {
  if (bytes.length < HEADER_BYTES + TRAILER_BYTES) return null;
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b || bytes[2] !== 8 || bytes[3] !== 0) return null;
  const end = deflateEnd(bytes, HEADER_BYTES, maxBytes);
  if (end === TOO_LARGE) return TOO_LARGE;
  if (end !== bytes.length - TRAILER_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { crc: view.getUint32(bytes.length - 8, true), size: view.getUint32(bytes.length - 4, true) };
}

export type Gunzipped = { kind: "ok"; plain: Uint8Array } | { kind: "failed"; reason: "gzip" | "too-large" };

export async function gunzipFile(platform: RelayPlatform, bytes: Uint8Array, maxBytes: number): Promise<Gunzipped> {
  const trailer = trailerOf(bytes, maxBytes);
  if (trailer === TOO_LARGE) return { kind: "failed", reason: "too-large" };
  if (trailer === null) return { kind: "failed", reason: "gzip" };
  let plain: Uint8Array | null;
  try {
    plain = await platform.gunzip(bytes, maxBytes);
  } catch {
    return { kind: "failed", reason: "gzip" };
  }
  if (plain === null) return { kind: "failed", reason: "too-large" };
  // The length is whole: `maxBytes` stays far below the trailer's 4 GiB wrap.
  return plain.length === trailer.size && crc32(plain) === trailer.crc
    ? { kind: "ok", plain }
    : { kind: "failed", reason: "gzip" };
}
