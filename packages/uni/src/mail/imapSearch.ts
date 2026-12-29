/**
 * What the student typed as IMAP SEARCH keys: every word must be in the sender, the recipients, the subject or the text, as mail
 * programs search. The keys the server decodes itself (FROM, TO, SUBJECT) stand beside TEXT, which some servers match against
 * the raw header, where "Übung" is encoded.
 *
 * A word goes out as a quoted string, or as a literal where it holds anything but printable ASCII (a quoted string can't), so
 * nothing typed can end the string and add a command of its own.
 */
import { bytesToByteString, utf8Encode } from "./bytes";

const KEYS = ["FROM", "TO", "SUBJECT", "TEXT"] as const;
const MAX_WORDS = 8;
const MAX_WORD_CHARS = 100;

/** The words a search looks for: split at white space, control characters dropped. */
export function searchWords(text: string): string[] {
  return text
    .normalize("NFC")
    .split(/\s+/)
    .map((word) => word.replace(/\p{Cc}/gu, "").slice(0, MAX_WORD_CHARS))
    .filter(Boolean)
    .slice(0, MAX_WORDS);
}

/** The criteria for `UID SEARCH` as `ImapConnection.command` takes them (a new part after each literal); null without a word. */
export function searchCriteria(text: string): string[] | null {
  const words = searchWords(text);
  if (!words.length) return null;
  const ascii = words.every((word) => /^[\x20-\x7e]+$/.test(word));
  const parts: string[] = [];
  let part = ascii ? "" : "CHARSET UTF-8";
  const add = (token: string) => (part += part && !part.endsWith(" ") ? ` ${token}` : token);
  for (const word of words) {
    KEYS.forEach((key, i) => {
      if (i < KEYS.length - 1) add("OR");
      add(key);
      if (/^[\x20-\x7e]+$/.test(word)) return add(`"${word.replace(/["\\]/g, "\\$&")}"`);
      const bytes = bytesToByteString(utf8Encode(word));
      add(`{${bytes.length}}`);
      parts.push(part);
      part = bytes;
    });
  }
  parts.push(part);
  return parts;
}

/** A search key for an id in a header, as a quoted string; null for an id that isn't plain ASCII (nothing can match it safely). */
export function headerKey(header: "MESSAGE-ID" | "REFERENCES" | "IN-REPLY-TO", id: string): string | null {
  return /^<[\x21-\x7e]+>$/.test(id) ? `HEADER ${header} "${id.replace(/["\\]/g, "\\$&")}"` : null;
}
