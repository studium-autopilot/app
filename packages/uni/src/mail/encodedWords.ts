/**
 * RFC 2047 encoded words in headers ("=?utf-8?B?…?=", "=?iso-8859-1?Q?…?="), both ways. Reading joins adjacent words (the space
 * between two encoded words is folding, not text) and decodes a run of words in one charset together, because senders split a
 * multi-byte character across two words. Raw 8-bit bytes outside encoded words are UTF-8 when valid, else Windows-1252.
 */
import { cleanLine } from "@studium-autopilot/core";
import { base64Decode, base64Encode, byteStringToBytes, bytesToByteString, concatBytes, utf8Encode } from "./bytes";
import { decodeCharset, decodeUndeclared } from "./charsets";

const ENCODED_WORD = /=\?([^?\s]{1,40})\?([BbQq])\?([^?\s]*)\?=/g;

function qDecode(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (c === "_") out.push(0x20);
    else if (c === "=" && /^[0-9A-Fa-f]{2}$/.test(text.slice(i + 1, i + 3))) {
      out.push(parseInt(text.slice(i + 1, i + 3), 16));
      i += 2;
    } else out.push(text.charCodeAt(i) & 0xff);
  }
  return Uint8Array.from(out);
}

/**
 * A header value as one line of text: encoded words decoded, folding and invisible characters removed, whitespace collapsed.
 * Bytes (as IMAP delivers headers) may hold raw 8-bit text; a string is text already (typed by the student).
 */
export function decodeHeader(raw: Uint8Array | string): string {
  const isText = typeof raw === "string";
  const text = isText ? raw : bytesToByteString(raw);
  const plain = (segment: string): string => (isText ? segment : decodeUndeclared(byteStringToBytes(segment)));
  const parts: string[] = [];
  // Assigned through `endRun` too, which narrowing can't see.
  let run = null as { charset: string; bytes: Uint8Array[] } | null;
  const endRun = (): void => {
    if (run) parts.push(decodeCharset(concatBytes(run.bytes), run.charset));
    run = null;
  };
  let index = 0;
  ENCODED_WORD.lastIndex = 0;
  for (let match = ENCODED_WORD.exec(text); match; match = ENCODED_WORD.exec(text)) {
    const between = text.slice(index, match.index);
    if (!(run && /^[ \t\r\n]*$/.test(between))) {
      endRun();
      if (between) parts.push(plain(between));
    }
    const charset = (match[1] ?? "").replace(/\*.*$/, "").toLowerCase(); // RFC 2231 language suffix
    const payload = match[3] ?? "";
    const bytes = (match[2] ?? "").toUpperCase() === "B" ? base64Decode(payload) : qDecode(payload);
    if (run && run.charset === charset) run.bytes.push(bytes);
    else {
      endRun();
      run = { charset, bytes: [bytes] };
    }
    index = match.index + match[0].length;
  }
  endRun();
  if (index < text.length) parts.push(plain(text.slice(index)));
  return cleanLine(parts.join(""));
}

/** UTF-8 bytes per encoded word: 42 bytes are 56 base64 characters, a word of 68, a header line under 78. */
const WORD_BYTES = 42;

/** Printable ASCII without "=?" stays as written. */
export function needsEncoding(text: string): boolean {
  return /[^\x20-\x7e]/.test(text) || text.includes("=?");
}

/**
 * Text as encoded words ("=?utf-8?B?…?="), split between characters, never inside one, and joined by folding (CRLF and a
 * space). Text that doesn't need encoding comes back unchanged.
 */
export function encodeHeaderWords(text: string): string {
  if (!needsEncoding(text)) return text;
  const words: string[] = [];
  let chunk: Uint8Array[] = [];
  let size = 0;
  const flush = (): void => {
    if (size) words.push(`=?utf-8?B?${base64Encode(concatBytes(chunk))}?=`);
    chunk = [];
    size = 0;
  };
  for (const character of text) {
    const bytes = utf8Encode(character);
    if (size + bytes.length > WORD_BYTES) flush();
    chunk.push(bytes);
    size += bytes.length;
  }
  flush();
  return words.join("\r\n ");
}
