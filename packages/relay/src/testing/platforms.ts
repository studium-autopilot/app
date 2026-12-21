/**
 * Test helpers: the WebCrypto platform the Worker and the Windows main process pass (the connector's `webPlatform` over Node's
 * globals), fixed random bytes so sealed formats can be pinned byte for byte, and a gzip whose bytes don't depend on a library:
 * stored deflate blocks (RFC 1951 §3.2.4) in a gzip member (RFC 1952), which every inflater opens.
 */
import { webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import { crc32 } from "../crc32";
import type { RelayPlatform } from "../platform";

export const webRelayPlatform: RelayPlatform = webPlatform(globalThis as unknown as WebGlobals);

const subtle = globalThis.crypto.subtle;
const buffer = (bytes: Uint8Array) => bytes as Uint8Array<ArrayBuffer>;

/** WebCrypto's own HMAC-SHA256, to hold the package's against. An empty key is HMAC's 64 zero bytes (WebCrypto refuses one). */
export async function nativeHmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const imported = await subtle.importKey(
    "raw",
    buffer(key.length ? key : new Uint8Array(64)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await subtle.sign("HMAC", imported, buffer(data)));
}

/** WebCrypto's own HKDF-SHA256. */
export async function nativeHkdf(
  secret: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  const imported = await subtle.importKey("raw", buffer(secret), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: buffer(salt), info: buffer(info) },
      imported,
      length * 8,
    ),
  );
}

/** `platform` with `randomBytes` handing out `chunks` in order (each of the length asked for), then failing. */
export function scriptedRandom(platform: RelayPlatform, ...chunks: Uint8Array[]): RelayPlatform {
  const queue = [...chunks];
  return {
    ...platform,
    crypto: {
      ...platform.crypto,
      randomBytes(length) {
        const next = queue.shift();
        if (next?.length !== length) throw new Error(`expected a scripted chunk of ${length} bytes`);
        return next;
      },
    },
  };
}

/** `platform` with `gzip` replaced (a fixed gzip, a bomb). */
export const withGzip = (platform: RelayPlatform, gzip: (data: Uint8Array) => Uint8Array): RelayPlatform => ({
  ...platform,
  gzip: async (data) => gzip(data),
});

/** `count` bytes counting up from `start`, wrapping at 256. */
export const counting = (start: number, count: number): Uint8Array =>
  Uint8Array.from({ length: count }, (_, i) => (start + i) & 0xff);

export const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export function fromHex(text: string): Uint8Array {
  const clean = text.replace(/\s/g, "");
  return Uint8Array.from({ length: clean.length / 2 }, (_, i) => parseInt(clean.slice(i * 2, i * 2 + 2), 16));
}

/** gzip of `data` in stored blocks: 18 bytes of header and trailer plus 5 a block of up to 65,535 bytes. */
export function storedGzip(data: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(data.length / 0xffff));
  const out = new Uint8Array(10 + blocks * 5 + data.length + 8);
  const view = new DataView(out.buffer);
  out.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff]);
  let at = 10;
  for (let block = 0; block < blocks; block++) {
    const part = data.subarray(block * 0xffff, (block + 1) * 0xffff);
    out[at] = block === blocks - 1 ? 1 : 0;
    view.setUint16(at + 1, part.length, true);
    view.setUint16(at + 3, part.length ^ 0xffff, true);
    out.set(part, at + 5);
    at += 5 + part.length;
  }
  view.setUint32(at, crc32(data), true);
  view.setUint32(at + 4, data.length >>> 0, true);
  return out;
}
