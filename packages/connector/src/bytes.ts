/**
 * Bytes as text and back without platform APIs: base64url (RFC 4648 §5, no padding) for ids, tokens and wrapped keys, and a
 * comparison whose time doesn't depend on where two values differ. Decoders are strict: anything outside the alphabet, or a
 * length no encoder makes, is null, so two spellings never stand for the same secret.
 */
const URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const VALUES = new Int16Array(128).fill(-1);
for (let i = 0; i < URL_ALPHABET.length; i++) VALUES[URL_ALPHABET.charCodeAt(i)] = i;
const digit = (n: number) => URL_ALPHABET.charAt(n & 63);

export function base64url(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = ((bytes[i] as number) << 16) | ((bytes[i + 1] as number) << 8) | (bytes[i + 2] as number);
    out += digit(n >> 18) + digit(n >> 12) + digit(n >> 6) + digit(n);
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = (bytes[i] as number) << 16;
    out += digit(n >> 18) + digit(n >> 12);
  } else if (rest === 2) {
    const n = ((bytes[i] as number) << 16) | ((bytes[i + 1] as number) << 8);
    out += digit(n >> 18) + digit(n >> 12) + digit(n >> 6);
  }
  return out;
}

export function fromBase64url(text: string): Uint8Array | null {
  if (text.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let at = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const value = code < 128 ? (VALUES[code] as number) : -1;
    if (value < 0) return null;
    buffer = ((buffer << 6) | value) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (buffer >> bits) & 0xff;
    }
  }
  // Leftover bits must be zero, else a second spelling of the same bytes would decode too.
  if (bits > 0 && (buffer & ((1 << bits) - 1)) !== 0) return null;
  return out;
}

const STANDARD = new Uint8Array(64);
for (let i = 0; i < 64; i++) STANDARD[i] = URL_ALPHABET.charCodeAt(i);
STANDARD[62] = 0x2b;
STANDARD[63] = 0x2f;

/**
 * Standard base64 with its padding (RFC 4648 §4) as ASCII bytes, never a string: what MCP's embedded resources carry, made in pieces
 * of a large file (`file/fileBlob.ts`). Pieces of a multiple of 3 bytes join into the base64 of the whole.
 */
export function base64Ascii(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(bytes.length / 3) * 4);
  let at = 0;
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = ((bytes[i] as number) << 16) | ((bytes[i + 1] as number) << 8) | (bytes[i + 2] as number);
    out[at++] = STANDARD[n >> 18] as number;
    out[at++] = STANDARD[(n >> 12) & 63] as number;
    out[at++] = STANDARD[(n >> 6) & 63] as number;
    out[at++] = STANDARD[n & 63] as number;
  }
  const rest = bytes.length - i;
  if (rest > 0) {
    const n = ((bytes[i] as number) << 16) | (rest === 2 ? (bytes[i + 1] as number) << 8 : 0);
    out[at++] = STANDARD[n >> 18] as number;
    out[at++] = STANDARD[(n >> 12) & 63] as number;
    out[at++] = rest === 2 ? (STANDARD[(n >> 6) & 63] as number) : 0x3d;
    out[at] = 0x3d;
  }
  return out;
}

/**
 * Standard base64 with its padding (RFC 4648 §4), as Apple's frameworks write it (App Attest's key ids and objects); strict like
 * `fromBase64url`.
 */
export function fromBase64(text: string): Uint8Array | null {
  const match = /^([A-Za-z0-9+/]*)(={0,2})$/.exec(text);
  if (!match || text.length % 4 !== 0 || (match[2] !== "" && (match[1] as string).length % 4 === 0)) return null;
  return fromBase64url((match[1] as string).replace(/\+/g, "-").replace(/\//g, "_"));
}

/** Exactly `length` bytes of base64url, else null. */
export function readKey(text: unknown, length: number): Uint8Array | null {
  if (typeof text !== "string") return null;
  const bytes = fromBase64url(text);
  return bytes !== null && bytes.length === length ? bytes : null;
}

/** Equal length and content, in time that depends only on the length. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= (a[i] as number) ^ (b[i] as number);
  return difference === 0;
}

export function concatBytes(...parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
