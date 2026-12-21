/**
 * Content-Transfer-Encoding: quoted-printable and base64 decoded leniently (mail in the wild breaks both), 7bit, 8bit and
 * binary passed through; an unknown encoding passes through too, so the text stays readable where it can. Writing uses
 * quoted-printable for the UTF-8 text of outgoing mail.
 */
import { base64Decode, utf8Encode } from "./bytes";

const HEX = (byte: number): number =>
  byte >= 0x30 && byte <= 0x39
    ? byte - 0x30
    : byte >= 0x41 && byte <= 0x46
      ? byte - 0x37
      : byte >= 0x61 && byte <= 0x66
        ? byte - 0x57
        : -1;

/** "=XX" is the byte, "=" at a line end is a soft break; anything else (a stray "=") stays as written. */
export function decodeQuotedPrintable(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length);
  let o = 0;
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i] ?? 0;
    if (byte !== 0x3d) {
      out[o++] = byte;
      continue;
    }
    // A soft break may have trailing spaces before its line end.
    let j = i + 1;
    while (bytes[j] === 0x20 || bytes[j] === 0x09) j++;
    if (bytes[j] === 0x0d && bytes[j + 1] === 0x0a) {
      i = j + 1;
      continue;
    }
    if (bytes[j] === 0x0a || j >= bytes.length) {
      i = j;
      continue;
    }
    const high = HEX(bytes[i + 1] ?? 0);
    const low = HEX(bytes[i + 2] ?? 0);
    if (high >= 0 && low >= 0) {
      out[o++] = (high << 4) | low;
      i += 2;
    } else out[o++] = byte;
  }
  return out.subarray(0, o);
}

export function decodeTransfer(bytes: Uint8Array, encoding: string | null): Uint8Array {
  switch ((encoding ?? "").trim().toLowerCase()) {
    case "quoted-printable":
      return decodeQuotedPrintable(bytes);
    case "base64":
      return base64Decode(bytes);
    default:
      return bytes;
  }
}

const LINE = 76;

/**
 * Text as quoted-printable UTF-8 with CRLF line ends: "\n" (or "\r\n") ends a line; lines are cut with soft breaks to at most
 * 76 characters, never inside an "=XX"; a space or tab at a line end is encoded.
 */
export function encodeQuotedPrintable(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  return lines.map(encodeLine).join("\r\n");
}

function encodeLine(line: string): string {
  const bytes = utf8Encode(line);
  const out: string[] = [];
  let current = "";
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i] ?? 0;
    const last = i === bytes.length - 1;
    const literal = (byte >= 33 && byte <= 126 && byte !== 0x3d) || ((byte === 0x20 || byte === 0x09) && !last);
    const piece = literal ? String.fromCharCode(byte) : `=${byte.toString(16).toUpperCase().padStart(2, "0")}`;
    // Room for the piece plus the soft break's "=", unless this is the line's last piece.
    if (current.length + piece.length > (last ? LINE : LINE - 1)) {
      out.push(`${current}=`);
      current = "";
    }
    current += piece;
  }
  out.push(current);
  return out.join("\r\n");
}
