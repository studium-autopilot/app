/**
 * Address lists as written in a header or typed by a student: `Erika Musterfrau <erika@example.org>`, `"Muster, Max"
 * <max@example.com>`, bare addresses, `erika@example.org (Erika)`, groups (`Team: a@example.org, b@example.org;`), RFC 2047
 * names. Separators are "," and, as Outlook writes them, ";". Entries that hold no usable address come back as `invalid`
 * instead of being dropped, so the app can point at them.
 */
import { cleanLine } from "@studium-autopilot/core";
import { decodeHeader } from "./encodedWords";
import type { MailAddress } from "./types";

export interface AddressList {
  addresses: MailAddress[];
  /** Entries without a usable address, trimmed, as written. */
  invalid: string[];
}

/**
 * A plain ASCII address the SMTP dialogue can carry: no spaces, quotes, brackets or line breaks, one "@", a dotted domain.
 * Internationalised addresses (SMTPUTF8) are not sent.
 */
const ADDRESS = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63})+$/;

export function isValidAddress(address: string): boolean {
  return address.length <= 254 && ADDRESS.test(address) && !address.startsWith(".") && !address.includes("..");
}

/** Top-level pieces: separated by "," or ";" outside quotes, comments and angle brackets; a group's "Name:" is dropped. */
function entries(text: string): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  let comment = 0;
  let angle = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (quoted) {
      current += c;
      if (c === "\\" && i + 1 < text.length) current += text.charAt(++i);
      else if (c === '"') quoted = false;
    } else if (comment > 0) {
      current += c;
      if (c === "\\" && i + 1 < text.length) current += text.charAt(++i);
      else if (c === "(") comment++;
      else if (c === ")") comment--;
    } else if (c === '"') {
      quoted = true;
      current += c;
    } else if (c === "(") {
      comment = 1;
      current += c;
    } else if (c === "<") {
      angle = true;
      current += c;
    } else if (c === ">") {
      angle = false;
      current += c;
    } else if (!angle && (c === "," || c === ";")) {
      out.push(current);
      current = "";
    } else if (!angle && c === ":") {
      current = ""; // "Group name:" before the group's members
    } else current += c;
  }
  out.push(current);
  return out.map((entry) => entry.trim()).filter(Boolean);
}

function unquote(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"'))
    return trimmed.slice(1, -1).replace(/\\(.)/g, "$1");
  return trimmed;
}

function withoutComments(text: string): { rest: string; comment: string } {
  let rest = "";
  let comment = "";
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (c === "(") depth++;
    else if (c === ")" && depth > 0) depth--;
    else if (depth > 0) comment += c;
    else rest += c;
  }
  return { rest, comment };
}

export function parseAddressList(text: string): AddressList {
  const result: AddressList = { addresses: [], invalid: [] };
  for (const entry of entries(text.replace(/\r?\n[ \t]*/g, " "))) {
    const angle = /^(.*)<([^<>]*)>\s*$/.exec(entry);
    const { rest, comment } = withoutComments(angle ? (angle[1] ?? "") : entry);
    const address = (angle ? (angle[2] ?? "") : rest).trim().replace(/^mailto:/i, "");
    const name = cleanLine(decodeHeader(unquote(angle ? rest : comment)));
    if (isValidAddress(address)) result.addresses.push({ name: name || null, address });
    else result.invalid.push(entry);
  }
  return result;
}
