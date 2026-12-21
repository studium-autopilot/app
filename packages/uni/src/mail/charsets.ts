/**
 * Text from the bytes of a mail part or header in its declared charset. Own small tables, because Hermes' TextDecoder knows only
 * UTF-8: UTF-8, US-ASCII, ISO-8859-1, ISO-8859-15 and Windows-1252 cover the mail students get. As in browsers, ISO-8859-1 is
 * read as Windows-1252 (mail programs label Windows text that way). An unknown charset is read as UTF-8 with replacement
 * characters: the text stays readable where it is ASCII, and nothing fails.
 */
import { WINDOWS_1252 } from "../html/entities";
import { isUtf8, utf8Decode } from "./bytes";

/** ISO-8859-15 differs from ISO-8859-1 in eight positions (€ Š š Ž ž Œ œ Ÿ). */
const LATIN_9: Readonly<Record<number, number>> = {
  0xa4: 0x20ac,
  0xa6: 0x0160,
  0xa8: 0x0161,
  0xb4: 0x017d,
  0xb8: 0x017e,
  0xbc: 0x0152,
  0xbd: 0x0153,
  0xbe: 0x0178,
};

type Charset = "utf-8" | "us-ascii" | "windows-1252" | "iso-8859-15";

const LABELS: Readonly<Record<string, Charset>> = {
  "utf-8": "utf-8",
  utf8: "utf-8",
  "unicode-1-1-utf-8": "utf-8",
  "us-ascii": "us-ascii",
  ascii: "us-ascii",
  "ansi_x3.4-1968": "us-ascii",
  "iso646-us": "us-ascii",
  "iso-8859-1": "windows-1252",
  iso8859_1: "windows-1252",
  "iso8859-1": "windows-1252",
  "iso_8859-1": "windows-1252",
  latin1: "windows-1252",
  l1: "windows-1252",
  "windows-1252": "windows-1252",
  cp1252: "windows-1252",
  "x-cp1252": "windows-1252",
  "iso-8859-15": "iso-8859-15",
  "iso8859-15": "iso-8859-15",
  "iso_8859-15": "iso-8859-15",
  "latin-9": "iso-8859-15",
  l9: "iso-8859-15",
};

function charsetOf(label: string | null): Charset | null {
  const key = (label ?? "").trim().replace(/^"|"$/g, "").toLowerCase();
  return LABELS[key] ?? null;
}

function singleByte(bytes: Uint8Array, high: (byte: number) => number): string {
  const codes = new Array<number>(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i] ?? 0;
    codes[i] = byte < 0x80 ? byte : high(byte);
  }
  let out = "";
  for (let i = 0; i < codes.length; i += 8192) out += String.fromCharCode(...codes.slice(i, i + 8192));
  return out;
}

const windows1252 = (byte: number): number => (byte <= 0x9f ? (WINDOWS_1252[byte - 0x80] ?? 0xfffd) : byte);

/** Decodes `bytes` in `charset` (a MIME label, any case); null or unknown reads as UTF-8. */
export function decodeCharset(bytes: Uint8Array, charset: string | null): string {
  switch (charsetOf(charset)) {
    case "windows-1252":
      return singleByte(bytes, windows1252);
    case "iso-8859-15":
      return singleByte(bytes, (byte) => LATIN_9[byte] ?? windows1252(byte));
    case "us-ascii":
      // 8-bit bytes in "ASCII" text are usually UTF-8 from a program that didn't say so, else Windows text.
      return isUtf8(bytes) ? utf8Decode(bytes) : singleByte(bytes, windows1252);
    default:
      return utf8Decode(bytes);
  }
}

/** Raw 8-bit header bytes (no charset declared): UTF-8 when they are valid UTF-8, else Windows-1252. */
export function decodeUndeclared(bytes: Uint8Array): string {
  return decodeCharset(bytes, "us-ascii");
}
