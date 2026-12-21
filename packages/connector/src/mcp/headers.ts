/**
 * Header values that mirror the body (`Mcp-Name`, `Mcp-Param-*`) may come Base64-encoded as `=?base64?…?=` when they aren't plain
 * ASCII. Decoded here without platform APIs, so the comparison with the body runs the same everywhere.
 */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const SENTINEL = /^=\?base64\?([A-Za-z0-9+/]*={0,2})\?=$/;

function base64Bytes(text: string): number[] | null {
  const clean = text.replace(/=+$/, "");
  if (clean.length % 4 === 1) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const value = ALPHABET.indexOf(char);
    if (value < 0) return null;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return bytes;
}

/** Strict UTF-8: null for malformed or overlong sequences. */
function utf8(bytes: readonly number[]): string | null {
  let out = "";
  for (let i = 0; i < bytes.length;) {
    const first = bytes[i] as number;
    const length =
      first < 0x80
        ? 1
        : first >= 0xc2 && first < 0xe0
          ? 2
          : first >= 0xe0 && first < 0xf0
            ? 3
            : first >= 0xf0 && first < 0xf5
              ? 4
              : 0;
    if (length === 0 || i + length > bytes.length) return null;
    let point = length === 1 ? first : first & (0xff >> (length + 1));
    for (let k = 1; k < length; k++) {
      const next = bytes[i + k] as number;
      if ((next & 0xc0) !== 0x80) return null;
      point = (point << 6) | (next & 0x3f);
    }
    if (
      (length === 3 && (point < 0x800 || (point >= 0xd800 && point <= 0xdfff))) ||
      (length === 4 && (point < 0x10000 || point > 0x10ffff))
    )
      return null;
    out += String.fromCodePoint(point);
    i += length;
  }
  return out;
}

/** The value a mirrored header stands for, or null when it is malformed (bad Base64, bad UTF-8, characters HTTP forbids). */
export function headerValue(raw: string): string | null {
  const encoded = SENTINEL.exec(raw);
  if (encoded) {
    const bytes = base64Bytes(encoded[1] ?? "");
    return bytes === null ? null : utf8(bytes);
  }
  return /^[\x20-\x7e\t]*$/.test(raw) ? raw : null;
}
