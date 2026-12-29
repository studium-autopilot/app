/**
 * What a "* n FETCH (…)" response says about one mail: UID, FLAGS, INTERNALDATE, RFC822.SIZE, ENVELOPE, BODYSTRUCTURE and body
 * sections. ENVELOPE strings are decoded (RFC 2047, raw 8-bit as UTF-8); BODYSTRUCTURE becomes a tree of parts with IMAP part
 * numbers ("1", "1.2"), lower-case types, decoded parameters and disposition. A shape this reader doesn't know is a protocol
 * error with a value-free signature, never a mail with missing fields.
 */
import { isoFromParts, toDayNumber } from "@studium-autopilot/core";
import { byteStringToBytes } from "./bytes";
import { decodeUndeclared } from "./charsets";
import { decodeHeader } from "./encodedWords";
import { MailProtocolError } from "./failure";
import { decodeParams } from "./headerParams";
import { bytesOf, listOf, numberOf, stringOf, type ImapValue } from "./imapParse";
import type { MailAddress } from "./types";

export interface Envelope {
  subject: string;
  from: MailAddress[];
  replyTo: MailAddress[];
  to: MailAddress[];
  cc: MailAddress[];
  bcc: MailAddress[];
  inReplyTo: string | null;
  messageId: string | null;
}

export interface BodyPart {
  /** For BODY[part]: "1", "1.2"; "" for a multipart at the top (its children are "1", "2", …). */
  part: string;
  /** Lower case, "type/subtype". */
  type: string;
  params: ReadonlyMap<string, string>;
  /** Content-Transfer-Encoding, lower case. */
  encoding: string;
  /** Encoded size in bytes. */
  size: number;
  disposition: string | null;
  dispositionParams: ReadonlyMap<string, string>;
  children: readonly BodyPart[];
  /** Content-ID: the HTML text can show the part in its place. */
  contentId: string | null;
  /** message/rfc822: the attached mail's subject. */
  innerSubject: string | null;
}

export interface FetchedMail {
  sequence: number;
  uid: number | null;
  flags: readonly string[] | null;
  internalDate: number | null;
  size: number | null;
  envelope: Envelope | null;
  body: BodyPart | null;
  /** Body sections by name ("BODY[1]", "BODY[HEADER.FIELDS (REFERENCES)]"), partial origins dropped. */
  sections: ReadonlyMap<string, Uint8Array | null>;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MAX_PARTS = 500;

/** "11-Nov-2026 09:05:00 +0100" → epoch ms. */
export function parseInternalDate(text: string): number | null {
  const match = /^ ?(\d{1,2})-([A-Za-z]{3})-(\d{4}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const month = MONTHS.indexOf((match[2] ?? "").toLowerCase()) + 1;
  if (!month) return null;
  const day = toDayNumber(isoFromParts(Number(match[3]), month, Number(match[1])));
  const offset = (match[7] === "-" ? -1 : 1) * (Number(match[8]) * 60 + Number(match[9]));
  const minutes = Number(match[4]) * 60 + Number(match[5]) - offset;
  return day * 86_400_000 + minutes * 60_000 + Number(match[6]) * 1000;
}

function addresses(value: ImapValue | undefined): MailAddress[] {
  const out: MailAddress[] = [];
  for (const entry of listOf(value) ?? []) {
    const fields = listOf(entry);
    if (!fields) throw new MailProtocolError("envelope address");
    const mailbox = stringOf(fields[2]);
    const host = stringOf(fields[3]);
    // Group start (no host) and group end (all NIL) carry no address.
    if (mailbox === null || host === null) continue;
    const name = bytesOf(fields[0]);
    const decodedName = name === null ? "" : decodeHeader(name);
    out.push({ name: decodedName || null, address: decodeUndeclared(byteStringToBytes(`${mailbox}@${host}`)).trim() });
  }
  return out;
}

/** "<id@host>" as written; null when the value holds none. */
export function messageIdOf(value: string | null): string | null {
  return /<[^<>\s]{1,250}>/.exec(value ?? "")?.[0] ?? null;
}

function envelopeOf(value: ImapValue | undefined): Envelope {
  const fields = listOf(value);
  if (!fields || fields.length < 10) throw new MailProtocolError("envelope");
  const subject = bytesOf(fields[1]);
  const from = addresses(fields[2]);
  const replyTo = addresses(fields[4]);
  return {
    subject: subject === null ? "" : decodeHeader(subject),
    from,
    replyTo,
    to: addresses(fields[5]),
    cc: addresses(fields[6]),
    bcc: addresses(fields[7]),
    inReplyTo: messageIdOf(stringOf(fields[8])),
    messageId: messageIdOf(stringOf(fields[9])),
  };
}

function paramsOf(value: ImapValue | undefined): ReadonlyMap<string, string> {
  const list = listOf(value) ?? [];
  const pairs: [string, string][] = [];
  for (let i = 0; i + 1 < list.length; i += 2) pairs.push([stringOf(list[i]) ?? "", stringOf(list[i + 1]) ?? ""]);
  return decodeParams(pairs);
}

function dispositionOf(value: ImapValue | undefined): {
  disposition: string | null;
  dispositionParams: ReadonlyMap<string, string>;
} {
  const list = listOf(value);
  const kind = list ? stringOf(list[0]) : null;
  return { disposition: kind ? kind.toLowerCase() : null, dispositionParams: paramsOf(list?.[1]) };
}

/** The BODYSTRUCTURE tree; depth and number of parts are bounded. */
export function bodyStructureOf(value: ImapValue | undefined): BodyPart {
  let count = 0;
  const build = (node: ImapValue | undefined, part: string, depth: number): BodyPart => {
    const fields = listOf(node);
    if (!fields || ++count > MAX_PARTS || depth > 32) throw new MailProtocolError("bodystructure");
    if (Array.isArray(fields[0])) {
      // The parts come first; the subtype ends them (the parameters after it are a list too).
      let first = 0;
      while (Array.isArray(fields[first])) first++;
      const childNodes = fields.slice(0, first);
      const rest = fields.slice(first);
      const children = childNodes.map((child, index) =>
        build(child, part ? `${part}.${index + 1}` : String(index + 1), depth + 1),
      );
      return {
        part,
        type: `multipart/${(stringOf(rest[0]) ?? "mixed").toLowerCase()}`,
        params: paramsOf(rest[1]),
        encoding: "7bit",
        size: children.reduce((sum, child) => sum + child.size, 0),
        ...dispositionOf(rest[2]),
        children,
        contentId: null,
        innerSubject: null,
      };
    }
    const type = `${(stringOf(fields[0]) ?? "").toLowerCase()}/${(stringOf(fields[1]) ?? "").toLowerCase()}`;
    const size = numberOf(fields[6]);
    if (size === null || type.length < 3) throw new MailProtocolError("bodystructure part");
    const own = part || "1";
    const isMessage = type === "message/rfc822" || type === "message/global";
    const extension = type.startsWith("text/") ? 8 : isMessage ? 10 : 7;
    return {
      part: own,
      type,
      params: paramsOf(fields[2]),
      encoding: (stringOf(fields[5]) ?? "7bit").toLowerCase(),
      size,
      ...dispositionOf(fields[extension + 1]),
      children: [],
      contentId: stringOf(fields[3]),
      innerSubject: isMessage && Array.isArray(fields[7]) ? envelopeOf(fields[7]).subject : null,
    };
  };
  return build(value, "", 0);
}

/** "BODY[1]<0>" → "BODY[1]"; whitespace inside the brackets collapsed, quotes dropped. */
export function sectionKey(name: string): string {
  return name
    .toUpperCase()
    .replace(/<\d+>$/, "")
    .replace(/"/g, "")
    .replace(/\s+/g, " ");
}

export function fetchedMail(sequence: number, values: readonly ImapValue[]): FetchedMail {
  const items = listOf(values[0]);
  if (!items) throw new MailProtocolError("FETCH shape");
  const mail: FetchedMail = {
    sequence,
    uid: null,
    flags: null,
    internalDate: null,
    size: null,
    envelope: null,
    body: null,
    sections: new Map(),
  };
  const sections = new Map<string, Uint8Array | null>();
  for (let i = 0; i + 1 < items.length; i += 2) {
    const key = (stringOf(items[i]) ?? "").toUpperCase();
    const value = items[i + 1];
    if (key === "UID") mail.uid = numberOf(value);
    else if (key === "FLAGS") mail.flags = (listOf(value) ?? []).map((flag) => (stringOf(flag) ?? "").toLowerCase());
    else if (key === "INTERNALDATE") mail.internalDate = parseInternalDate(stringOf(value) ?? "");
    else if (key === "RFC822.SIZE") mail.size = numberOf(value);
    else if (key === "ENVELOPE") mail.envelope = envelopeOf(value);
    else if (key === "BODYSTRUCTURE") mail.body = bodyStructureOf(value);
    else if (key.startsWith("BODY[") || key.startsWith("BINARY[")) {
      sections.set(sectionKey(key), value instanceof Uint8Array ? value : null);
    }
  }
  return { ...mail, sections };
}

/** Header lines by lower-case name, folded lines joined (from a "BODY[HEADER.FIELDS (…)]" section). */
export function headerFields(section: Uint8Array | null): ReadonlyMap<string, string> {
  const fields = new Map<string, string>();
  for (const line of (stringOf(section) ?? "").replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon > 0) fields.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
  }
  return fields;
}

/** Message-IDs in a References header, at most 50. */
export function referencesOf(header: string): string[] {
  return (header.match(/<[^<>\s]{1,250}>/g) ?? []).slice(0, 50);
}
