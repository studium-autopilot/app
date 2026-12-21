/**
 * MIME parameters (Content-Type, Content-Disposition), both ways. Reading takes the name/value pairs IMAP's BODYSTRUCTURE lists
 * and joins RFC 2231 sections ("filename*0*=utf-8''…", "filename*1*=…") in their charset; a plain value may hold RFC 2047 words
 * (as Outlook writes file names) or raw UTF-8. Writing quotes ASCII values and uses RFC 2231 for the rest.
 */
import { cleanLine } from "@studium-autopilot/core";
import { byteStringToBytes, bytesToByteString, utf8Encode } from "./bytes";
import { decodeCharset } from "./charsets";
import { decodeHeader } from "./encodedWords";

const MAX_SECTIONS = 64;

interface Sections {
  plain: string | null;
  /** By section number; `extended` sections are percent-encoded. */
  parts: Map<number, { value: string; extended: boolean }>;
}

function percentDecode(value: string): string {
  return value.replace(/%([0-9A-Fa-f]{2})/g, (_whole, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

/** Pairs as IMAP lists them (values as byte strings or bytes); names in lower case, values decoded. */
export function decodeParams(pairs: readonly (readonly [string, string | Uint8Array])[]): Map<string, string> {
  const byName = new Map<string, Sections>();
  for (const [rawName, rawValue] of pairs) {
    const value = typeof rawValue === "string" ? rawValue : bytesToByteString(rawValue);
    const match = /^([^*]+)(?:\*(\d{1,3}))?(\*)?$/.exec(rawName.trim().toLowerCase());
    if (!match) continue;
    const name = match[1] ?? "";
    const sections = byName.get(name) ?? { plain: null, parts: new Map() };
    byName.set(name, sections);
    if (match[2] === undefined && match[3] === undefined) sections.plain = value;
    else if (sections.parts.size < MAX_SECTIONS)
      sections.parts.set(Number(match[2] ?? 0), { value, extended: match[3] === "*" });
  }
  const out = new Map<string, string>();
  for (const [name, sections] of byName) {
    const extended = joinSections(sections.parts);
    if (extended !== null) out.set(name, extended);
    else if (sections.plain !== null) out.set(name, decodeHeader(byteStringToBytes(sections.plain)));
  }
  return out;
}

/** RFC 2231: sections in order from 0 without gaps; the first extended one carries "charset'language'". */
function joinSections(parts: Sections["parts"]): string | null {
  if (!parts.has(0)) return null;
  let charset: string | null = null;
  let bytes = "";
  for (let n = 0; parts.has(n); n++) {
    const part = parts.get(n);
    if (!part) break;
    let value = part.value;
    if (part.extended && n === 0) {
      const quote = /^([^']*)'[^']*'/.exec(value);
      if (quote) {
        charset = quote[1] || null;
        value = value.slice(quote[0].length);
      }
    }
    bytes += part.extended ? percentDecode(value) : value;
  }
  return cleanLine(decodeCharset(byteStringToBytes(bytes), charset));
}

/** Characters RFC 2231 lets stand unencoded (attribute-char). */
const ATTRIBUTE_CHAR = /^[A-Za-z0-9!#$&+.^_`|~-]$/;
const SECTION_CHARS = 60;

/**
 * One parameter as written in a header: `name="value"` for printable ASCII, else `name*=utf-8''…` (RFC 2231), cut into
 * `name*0*`, `name*1*`, … sections of at most 60 characters. Returns the pieces; the caller joins them with "; " and folding.
 */
export function encodeParam(name: string, value: string): string[] {
  if (/^[\x20-\x7e]*$/.test(value) && value.length <= SECTION_CHARS)
    return [`${name}="${value.replace(/["\\]/g, "\\$&")}"`];
  const encoded: string[] = [];
  for (const byte of utf8Encode(value)) {
    const character = String.fromCharCode(byte);
    encoded.push(ATTRIBUTE_CHAR.test(character) ? character : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`);
  }
  const sections: string[] = [];
  let current = "utf-8''";
  for (const piece of encoded) {
    if (current.length + piece.length > SECTION_CHARS) {
      sections.push(current);
      current = "";
    }
    current += piece;
  }
  sections.push(current);
  if (sections.length === 1) return [`${name}*=${sections[0] ?? ""}`];
  return sections.map((section, index) => `${name}*${index}*=${section}`);
}
