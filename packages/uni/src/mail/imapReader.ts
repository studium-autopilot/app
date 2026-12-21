/**
 * Framing of IMAP answers on a socket: a response is a line ending in CRLF, unless the line ends in a literal announcement
 * ("{123}" or "{123+}"), which is followed by exactly that many bytes and then the rest of the response. Literals stay bytes
 * (an attachment can be tens of megabytes); lines become byte strings. Bounded: a line or a literal over the limit, all of a
 * response's bytes over the limit, or more than `MAX_RESPONSE_LINES` lines are a protocol error, not memory exhaustion.
 * Only a data line announces a literal: a continuation ("+ …"), a tagged status ("a1 OK …") or an untagged one ("* OK", "* NO",
 * "* BAD", "* BYE", "* PREAUTH") ends the response even when its text ends in "{5}", so server text can't swallow what follows.
 */
import { bytesToByteString } from "./bytes";
import { MailProtocolError } from "./failure";
import type { MailSocket } from "./types";

/** `lines[i]` is followed by `literals[i]`; the last line has none. Lines are byte strings without their CRLF. */
export interface RawResponse {
  lines: string[];
  literals: Uint8Array[];
}

export interface ByteReader {
  /** The next line without its line end (CRLF or a lone LF); null at the end of the stream. */
  line(timeoutMs: number): Promise<string | null>;
  /** Exactly `count` bytes; null at the end of the stream. */
  bytes(count: number, timeoutMs: number): Promise<Uint8Array | null>;
  /** Bytes received but not read yet. */
  buffered(): number;
}

const LITERAL = /\{(\d{1,10})\+?\}$/;
/** A status or continuation line, whose last characters are human text and never a literal. */
const STATUS_LINE = /^(?:\+(?: |$)|\* (?:OK|NO|BAD|BYE|PREAUTH)(?: |$)|[^\s*+]+ (?:OK|NO|BAD)(?: |$))/i;
/** More lines than any answer the app asks for has (a page of 200 mails is 200 lines plus their literals'). */
export const MAX_RESPONSE_LINES = 4096;

/** Buffered reading of lines and byte counts from a socket (IMAP and SMTP); `maxBytes` bounds a line and a literal. */
export function createByteReader(socket: MailSocket, maxBytes: number): ByteReader {
  let buffer: Uint8Array = new Uint8Array(0);
  let start = 0;

  const append = (chunk: Uint8Array): void => {
    if (start >= buffer.length) buffer = chunk;
    else {
      const rest = buffer.subarray(start);
      const joined = new Uint8Array(rest.length + chunk.length);
      joined.set(rest);
      joined.set(chunk, rest.length);
      buffer = joined;
    }
    start = 0;
  };

  return {
    async line(timeoutMs) {
      let searched = 0;
      for (;;) {
        const lf = buffer.indexOf(0x0a, start + searched);
        if (lf >= 0) {
          const end = lf > start && buffer[lf - 1] === 0x0d ? lf - 1 : lf;
          const text = bytesToByteString(buffer, start, end);
          start = lf + 1;
          return text;
        }
        searched = buffer.length - start;
        if (searched > maxBytes) throw new MailProtocolError("line too long");
        const chunk = await socket.read(timeoutMs);
        if (chunk === null) return null;
        append(chunk);
      }
    },
    async bytes(count, timeoutMs) {
      if (count > maxBytes) throw new MailProtocolError("literal too large");
      const out = new Uint8Array(count);
      let have = Math.min(count, buffer.length - start);
      out.set(buffer.subarray(start, start + have));
      start += have;
      while (have < count) {
        const chunk = await socket.read(timeoutMs);
        if (chunk === null) return null;
        const take = Math.min(count - have, chunk.length);
        out.set(chunk.subarray(0, take), have);
        have += take;
        if (take < chunk.length) {
          buffer = chunk;
          start = take;
        }
      }
      return out;
    },
    buffered: () => buffer.length - start,
  };
}

/** The next whole IMAP response with its literals; null at the end of the stream. */
export async function readResponse(
  reader: ByteReader,
  timeoutMs: number,
  maxBytes: number,
): Promise<RawResponse | null> {
  const response: RawResponse = { lines: [], literals: [] };
  let total = 0;
  for (;;) {
    const line = await reader.line(timeoutMs);
    if (line === null) return null;
    response.lines.push(line);
    total += line.length;
    if (total > maxBytes) throw new MailProtocolError("response too large");
    // Only the first line can be a status; a later one continues a data response after a literal.
    const literal = response.lines.length === 1 && STATUS_LINE.test(line) ? null : LITERAL.exec(line);
    if (!literal) return response;
    if (response.lines.length >= MAX_RESPONSE_LINES) throw new MailProtocolError("response too many lines");
    const count = Number(literal[1]);
    total += count;
    if (total > maxBytes) throw new MailProtocolError("literal too large");
    const bytes = await reader.bytes(count, timeoutMs);
    if (bytes === null) return null;
    response.literals.push(bytes);
  }
}
