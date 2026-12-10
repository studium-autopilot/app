/**
 * Bytes and the text encodings mail needs, in plain TypeScript (Hermes has no Buffer, and its TextDecoder knows only UTF-8):
 * UTF-8 both ways, base64 both ways, and "byte strings", where each character is one byte (0–255), for protocol lines.
 */

export function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  let length = 0;
  for (const part of parts) length += part.length;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Each character's low byte; for ASCII protocol text and byte strings. */
export function byteStringToBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

/** One character per byte (Latin-1 code points). */
export function bytesToByteString(bytes: Uint8Array, from = 0, to = bytes.length): string {
  let out = "";
  for (let i = from; i < to; i += 8192) out += String.fromCharCode(...bytes.subarray(i, Math.min(to, i + 8192)));
  return out;
}

export function utf8Encode(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const low = text.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
        i++;
      }
    }
    if (code >= 0xd800 && code <= 0xdfff) code = 0xfffd; // a lone surrogate
    if (code < 0x80) out.push(code);
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
  }
  return Uint8Array.from(out);
}

function decodeUtf8(bytes: Uint8Array): { text: string; errors: number } {
  const chunks: string[] = [];
  let codes: number[] = [];
  let errors = 0;
  const flush = (): void => {
    chunks.push(String.fromCodePoint(...codes));
    codes = [];
  };
  let i = 0;
  while (i < bytes.length) {
    const first = bytes[i] ?? 0;
    let need = 0;
    let code = first;
    let min = 0;
    if (first >= 0xc2 && first <= 0xdf) [need, code, min] = [1, first & 0x1f, 0x80];
    else if (first >= 0xe0 && first <= 0xef) [need, code, min] = [2, first & 0x0f, 0x800];
    else if (first >= 0xf0 && first <= 0xf4) [need, code, min] = [3, first & 0x07, 0x10000];
    else if (first >= 0x80) need = -1;
    let ok = need >= 0 && i + need < bytes.length;
    for (let k = 1; ok && k <= need; k++) {
      const next = bytes[i + k] ?? 0;
      if ((next & 0xc0) !== 0x80) ok = false;
      else code = (code << 6) | (next & 0x3f);
    }
    if (ok && (code < min || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff))) ok = false;
    if (ok) {
      codes.push(code);
      i += need + 1;
    } else {
      codes.push(0xfffd);
      errors++;
      i += 1;
    }
    if (codes.length >= 8192) flush();
  }
  flush();
  return { text: chunks.join(""), errors };
}

/** Broken sequences, overlong forms and surrogates become U+FFFD, one per bad byte. */
export function utf8Decode(bytes: Uint8Array): string {
  return decodeUtf8(bytes).text;
}

/** True when the bytes are valid UTF-8 (pure ASCII included). */
export function isUtf8(bytes: Uint8Array): boolean {
  return decodeUtf8(bytes).errors === 0;
}

const ALPHABET = byteStringToBytes("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/");
const VALUES = new Int16Array(256).fill(-1);
ALPHABET.forEach((code, value) => (VALUES[code] = value));
const PAD = 0x3d;

/** Base64 as ASCII bytes; with `lineLength` (a multiple of 4) broken into CRLF-terminated lines, as MIME bodies need. */
export function base64EncodeBytes(bytes: Uint8Array, lineLength = 0): Uint8Array {
  const chars = Math.ceil(bytes.length / 3) * 4;
  const out = new Uint8Array(chars + (lineLength > 0 ? Math.ceil(chars / lineLength) * 2 : 0));
  let o = 0;
  let column = 0;
  for (let i = 0; i < bytes.length; i += 3) {
    const triple = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out[o++] = ALPHABET[triple >> 18] ?? PAD;
    out[o++] = ALPHABET[(triple >> 12) & 63] ?? PAD;
    out[o++] = i + 1 < bytes.length ? (ALPHABET[(triple >> 6) & 63] ?? PAD) : PAD;
    out[o++] = i + 2 < bytes.length ? (ALPHABET[triple & 63] ?? PAD) : PAD;
    column += 4;
    if (lineLength > 0 && column >= lineLength) {
      out[o++] = 13;
      out[o++] = 10;
      column = 0;
    }
  }
  if (lineLength > 0 && column > 0) {
    out[o++] = 13;
    out[o++] = 10;
  }
  return out.subarray(0, o);
}

export function base64Encode(bytes: Uint8Array): string {
  return bytesToByteString(base64EncodeBytes(bytes));
}

/** Lenient, as mail needs: characters outside the alphabet (line breaks, spaces) are skipped; "=" ends a group, so two encodings
 * glued together still decode. */
export function base64Decode(input: Uint8Array | string): Uint8Array {
  const length = input.length;
  const out = new Uint8Array(Math.floor((length * 3) / 4) + 3);
  const at = typeof input === "string" ? (i: number) => input.charCodeAt(i) & 0xff : (i: number) => input[i] ?? 0;
  let buffer = 0;
  let bits = 0;
  let written = 0;
  for (let i = 0; i < length; i++) {
    const code = at(i);
    if (code === PAD) {
      bits = 0;
      continue;
    }
    const value = VALUES[code] ?? -1;
    if (value < 0) continue;
    buffer = ((buffer << 6) | value) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[written++] = (buffer >> bits) & 0xff;
    }
  }
  return out.subarray(0, written);
}
