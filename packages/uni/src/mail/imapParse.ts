/**
 * IMAP responses from their raw lines: continuation ("+"), tagged and untagged status responses with their response code
 * ("[CAPABILITY …]", "[AUTHENTICATIONFAILED]"), and untagged data ("* 12 FETCH (…)", "* SEARCH 3 4", "* LIST (…) "/" INBOX").
 * Data values are atoms (strings, numbers and flags included), strings (quoted or literal, as bytes), NIL (null) and lists.
 * An atom keeps a bracketed section with its spaces ("BODY[HEADER.FIELDS (REFERENCES)]"). The tokenizer runs without recursion.
 */
import { byteStringToBytes, bytesToByteString } from "./bytes";
import { MailProtocolError } from "./failure";
import type { RawResponse } from "./imapReader";

export type ImapValue = string | Uint8Array | null | ImapValue[];

export type ImapStatus = "OK" | "NO" | "BAD";

export type ImapResponse =
  | { kind: "continuation" }
  | { kind: "tagged"; tag: string; status: ImapStatus; code: string | null; text: string }
  | { kind: "status"; status: ImapStatus | "BYE" | "PREAUTH"; code: string | null }
  | { kind: "data"; name: string; number: number | null; values: ImapValue[] };

const MAX_DEPTH = 64;
const STATUS = new Set(["OK", "NO", "BAD", "BYE", "PREAUTH"]);
const ATOM_END = new Set([" ", "(", ")", '"']);

/** Values from `offset` in the first line to the end of the response, literals in their places. */
export function parseValues(raw: RawResponse, offset: number): ImapValue[] {
  const root: ImapValue[] = [];
  const stack: ImapValue[][] = [root];
  let lineIndex = 0;
  let text = raw.lines[0] ?? "";
  let i = offset;
  const top = (): ImapValue[] => stack[stack.length - 1] ?? root;
  for (;;) {
    if (i >= text.length) break;
    const c = text.charAt(i);
    if (c === " ") {
      i++;
    } else if (c === "(") {
      if (stack.length > MAX_DEPTH) throw new MailProtocolError("nesting too deep");
      const list: ImapValue[] = [];
      top().push(list);
      stack.push(list);
      i++;
    } else if (c === ")") {
      if (stack.length > 1) stack.pop();
      i++;
    } else if (c === '"') {
      let value = "";
      let j = i + 1;
      for (; j < text.length; j++) {
        const d = text.charAt(j);
        if (d === "\\" && j + 1 < text.length) value += text.charAt(++j);
        else if (d === '"') break;
        else value += d;
      }
      if (j >= text.length) throw new MailProtocolError("unterminated string");
      top().push(byteStringToBytes(value));
      i = j + 1;
    } else if (c === "{" && /^\{\d{1,10}\+?\}$/.test(text.slice(i))) {
      const literal = raw.literals[lineIndex];
      if (!literal) throw new MailProtocolError("missing literal");
      top().push(literal);
      lineIndex++;
      text = raw.lines[lineIndex] ?? "";
      i = 0;
    } else {
      let j = i;
      while (j < text.length && !ATOM_END.has(text.charAt(j))) {
        if (text.charAt(j) === "[") {
          const close = text.indexOf("]", j);
          j = close < 0 ? text.length : close + 1;
        } else j++;
      }
      const atom = text.slice(i, j);
      top().push(atom.toUpperCase() === "NIL" ? null : atom);
      i = j;
    }
  }
  return root;
}

/** "[CODE args] text" → code and text. */
function splitCode(rest: string): { code: string | null; text: string } {
  if (!rest.startsWith("[")) return { code: null, text: rest };
  const close = rest.indexOf("]");
  if (close < 0) return { code: null, text: rest };
  return { code: rest.slice(1, close), text: rest.slice(close + 1).trim() };
}

export function parseResponse(raw: RawResponse): ImapResponse {
  const line = raw.lines[0] ?? "";
  if (line.startsWith("+")) return { kind: "continuation" };
  const space = line.indexOf(" ");
  const first = space < 0 ? line : line.slice(0, space);
  const rest = space < 0 ? "" : line.slice(space + 1);
  if (first !== "*") {
    const match = /^(OK|NO|BAD)(?: (.*))?$/i.exec(rest);
    if (!match) throw new MailProtocolError("tagged without status");
    const { code, text } = splitCode(match[2] ?? "");
    return { kind: "tagged", tag: first, status: (match[1] ?? "").toUpperCase() as ImapStatus, code, text };
  }
  const word = /^(\S+)(?: |$)/.exec(rest)?.[1] ?? "";
  if (STATUS.has(word.toUpperCase())) {
    return {
      kind: "status",
      status: word.toUpperCase() as ImapStatus,
      code: splitCode(rest.slice(word.length + 1)).code,
    };
  }
  if (/^\d{1,10}$/.test(word)) {
    const name = /^\S+ (\S+)/.exec(rest)?.[1] ?? "";
    const offset = 2 + word.length + 1 + name.length;
    return { kind: "data", name: name.toUpperCase(), number: Number(word), values: parseValues(raw, offset) };
  }
  return { kind: "data", name: word.toUpperCase(), number: null, values: parseValues(raw, 2 + word.length) };
}

/** The code's keyword ("AUTHENTICATIONFAILED", "CAPABILITY"), upper case; null without one. */
export function codeWord(code: string | null): string | null {
  const word = /^[A-Za-z][A-Za-z0-9.-]*/.exec(code ?? "")?.[0];
  return word ? word.toUpperCase() : null;
}

/** An atom or string as a byte string; null for NIL and lists. */
export function stringOf(value: ImapValue | undefined): string | null {
  if (typeof value === "string") return value;
  return value instanceof Uint8Array ? bytesToByteString(value) : null;
}

/** An atom or string as bytes; null for NIL and lists. */
export function bytesOf(value: ImapValue | undefined): Uint8Array | null {
  if (typeof value === "string") return byteStringToBytes(value);
  return value instanceof Uint8Array ? value : null;
}

export function numberOf(value: ImapValue | undefined): number | null {
  const text = stringOf(value);
  return text !== null && /^\d{1,15}$/.test(text) ? Number(text) : null;
}

export function listOf(value: ImapValue | undefined): ImapValue[] | null {
  return Array.isArray(value) ? value : null;
}
