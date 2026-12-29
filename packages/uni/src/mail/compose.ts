/**
 * An outgoing mail as RFC 5322 bytes: Date in Berlin time with its offset, From, To, Cc (Bcc never in a header), Subject as
 * RFC 2047 words when it isn't ASCII, Message-ID, In-Reply-To and References, the text as quoted-printable UTF-8, and
 * attachments as base64 parts of a multipart/mixed with RFC 2231 file names. CRLF line ends throughout; dot-stuffing is the
 * SMTP layer's. A pure function: time and randomness come in.
 */
import { berlinOffsetMinutes, parseIsoDate, toBerlin, weekday, type Clock } from "@studium-autopilot/core";
import { MAIL_MESSAGE_ID_DOMAIN } from "../config";
import { isValidAddress } from "./addresses";
import { base64EncodeBytes, byteStringToBytes, concatBytes } from "./bytes";
import { encodeHeaderWords, needsEncoding } from "./encodedWords";
import { MailProtocolError } from "./failure";
import { encodeParam } from "./headerParams";
import { encodeQuotedPrintable } from "./transferEncoding";
import type { DraftMail, MailAddress, OutgoingAttachment, OutgoingMail } from "./types";

export interface ComposeDeps {
  clock: Clock;
  /** Uniform in [0, 1), for the Message-ID and the boundary. */
  random(): number;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LINE = 78;
const ATOMS = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~ -]+$/;
const MIME_TYPE = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/;

const pad = (value: number): string => String(value).padStart(2, "0");

/** "Wed, 11 Nov 2026 14:05:09 +0100", Berlin wall time. */
export function rfc5322Date(utcMs: number): string {
  const berlin = toBerlin(utcMs);
  const parts = parseIsoDate(berlin.date);
  if (!parts) throw new Error("rfc5322Date: no Berlin date");
  const offset = berlinOffsetMinutes(utcMs);
  const seconds = Math.floor((((utcMs % 60_000) + 60_000) % 60_000) / 1000);
  const time = `${pad(Math.floor(berlin.minute / 60))}:${pad(berlin.minute % 60)}:${pad(seconds)}`;
  return `${DAYS[weekday(berlin.date) - 1]}, ${parts.day} ${MONTHS[parts.month - 1]} ${parts.year} ${time} +${pad(offset / 60)}00`;
}

/** One line of header text: line breaks and other control characters become spaces, so nothing can start a new header. */
function headerText(text: string): string {
  let out = "";
  for (const character of text) {
    const code = character.charCodeAt(0);
    out += code < 0x20 || code === 0x7f ? " " : character;
  }
  return out.replace(/\s+/g, " ").trim();
}

function phrase(name: string): string {
  const text = headerText(name);
  if (needsEncoding(text)) return encodeHeaderWords(text);
  return ATOMS.test(text) ? text : `"${text.replace(/["\\]/g, "\\$&")}"`;
}

/** Throws `MailProtocolError` for an address that isn't a plain valid one (a line break in it would start a new header). */
export function formatAddress(address: MailAddress): string {
  if (!isValidAddress(address.address)) throw new MailProtocolError("compose invalid-address");
  const name = address.name ? headerText(address.name) : "";
  return name ? `${phrase(name)} <${address.address}>` : address.address;
}

/** "Name: a, b": folded before an item that would run past 78 characters. */
function listHeader(name: string, items: readonly string[]): string {
  let out = `${name}:`;
  let column = out.length;
  items.forEach((item, index) => {
    // An item may be folded itself (a name in encoded words): what counts is its first and its last line.
    const lines = item.split("\r\n");
    if (index > 0) {
      out += ",";
      column += 1;
      if (column + 1 + (lines[0] ?? "").length > LINE) {
        out += "\r\n";
        column = 0;
      }
    }
    out += ` ${item}`;
    column = lines.length > 1 ? (lines[lines.length - 1] ?? "").length : column + 1 + item.length;
  });
  return out;
}

/** A header of plain words, folded at spaces before 78 characters (a longer word stays whole). */
function wordsHeader(name: string, text: string): string {
  const words = text.split(" ");
  let out = `${name}:`;
  let column = out.length;
  for (const word of words) {
    if (column + 1 + word.length > LINE && column > name.length + 1) {
      out += "\r\n";
      column = 0;
    }
    out += ` ${word}`;
    column += 1 + word.length;
  }
  return out;
}

function subjectHeader(subject: string): string {
  const text = headerText(subject);
  return needsEncoding(text) ? `Subject: ${encodeHeaderWords(text)}` : wordsHeader("Subject", text);
}

function randomHex(random: () => number, groups: number): string {
  let out = "";
  for (let i = 0; i < groups; i++)
    out += Math.floor(random() * 0x1_0000_0000)
      .toString(16)
      .padStart(8, "0");
  return out;
}

function attachmentPart(attachment: OutgoingAttachment): Uint8Array {
  const mimeType = MIME_TYPE.test(attachment.mimeType.toLowerCase())
    ? attachment.mimeType.toLowerCase()
    : "application/octet-stream";
  const fileName = headerText(attachment.fileName) || "attachment";
  const headers = [
    [`Content-Type: ${mimeType}`, ...encodeParam("name", fileName)].join(";\r\n "),
    [`Content-Disposition: attachment`, ...encodeParam("filename", fileName)].join(";\r\n "),
    "Content-Transfer-Encoding: base64",
  ];
  return concatBytes([byteStringToBytes(`${headers.join("\r\n")}\r\n\r\n`), base64EncodeBytes(attachment.bytes, 76)]);
}

const TEXT_HEADERS = "Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable";

/** The mail as it goes to the server and into the sent folder. */
export function composeMail(mail: OutgoingMail, deps: ComposeDeps): Uint8Array {
  return compose(mail, [], deps);
}

/** A draft as it goes into the drafts folder: the only mail that carries its Bcc, or it would be lost until the draft is sent. */
export function composeDraft(mail: DraftMail, deps: ComposeDeps): Uint8Array {
  return compose(mail, mail.bcc.length ? [listHeader("Bcc", mail.bcc.map(formatAddress))] : [], deps);
}

function compose(mail: DraftMail, bcc: readonly string[], deps: ComposeDeps): Uint8Array {
  const headers = [`Date: ${rfc5322Date(deps.clock.now())}`];
  if (mail.from) headers.push(listHeader("From", [formatAddress(mail.from)]));
  if (mail.to.length) headers.push(listHeader("To", mail.to.map(formatAddress)));
  if (mail.cc.length) headers.push(listHeader("Cc", mail.cc.map(formatAddress)));
  headers.push(
    ...bcc,
    subjectHeader(mail.subject),
    `Message-ID: <${randomHex(deps.random, 4)}@${MAIL_MESSAGE_ID_DOMAIN}>`,
  );
  const inReplyTo = mail.inReplyTo && /^<[^<>\s]+>$/.test(mail.inReplyTo) ? mail.inReplyTo : null;
  if (inReplyTo) headers.push(`In-Reply-To: ${inReplyTo}`);
  const references = mail.references.filter((id) => /^<[^<>\s]+>$/.test(id));
  if (references.length) headers.push(`References: ${references.join("\r\n ")}`);
  headers.push("MIME-Version: 1.0");
  const text = `${encodeQuotedPrintable(mail.text.replace(/\n+$/, ""))}\r\n`;
  if (!mail.attachments.length) return byteStringToBytes(`${headers.join("\r\n")}\r\n${TEXT_HEADERS}\r\n\r\n${text}`);

  const boundary = `=_${randomHex(deps.random, 3)}`;
  const parts: Uint8Array[] = [
    byteStringToBytes(`${headers.join("\r\n")}\r\nContent-Type: multipart/mixed;\r\n boundary="${boundary}"\r\n\r\n`),
    byteStringToBytes(`--${boundary}\r\n${TEXT_HEADERS}\r\n\r\n${text}`),
  ];
  for (const attachment of mail.attachments) {
    parts.push(byteStringToBytes(`--${boundary}\r\n`), attachmentPart(attachment));
  }
  parts.push(byteStringToBytes(`--${boundary}--\r\n`));
  return concatBytes(parts);
}
