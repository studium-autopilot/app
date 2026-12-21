/**
 * File and folder names from ILIAS titles, safe on iOS, macOS, Windows and Android: no path or reserved characters, no
 * invisible or direction-changing characters, NFC, no leading or trailing dots and spaces, at most 120 characters and 240 UTF-8
 * bytes with the extension kept. The documents layer prefixes the module code; pass a smaller limit to leave room for it.
 */
import { collapseWhitespace, nfc, stripInvisible, utf8Length } from "@studium-autopilot/core";

export interface NameLimits {
  maxChars: number;
  maxBytes: number;
}

const DEFAULT_LIMITS: NameLimits = { maxChars: 120, maxBytes: 240 };
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

function cut(text: string, maxChars: number, maxBytes: number): string {
  let out = "";
  for (const character of text) {
    const next = out + character;
    if (next.length > maxChars || utf8Length(next) > maxBytes) break;
    out = next;
  }
  return out;
}

/** Windows' device names, also before the first dot ("con.notes.pdf", "nul.v1.pdf"), and with spaces before that dot. */
const isReserved = (name: string): boolean => RESERVED.test((name.split(".")[0] ?? "").trim());

/** `text` within the room, without trailing dots and spaces, which the cut may have left at its end. */
const fitted = (text: string, chars: number, bytes: number): string => cut(text, chars, bytes).replace(/[. ]+$/, "");

/** A safe name from `title` plus `.extension` (lower case, not doubled when the title already ends with it). */
export function safeFileName(
  title: string,
  extension: string | null,
  fallback: string,
  limits: NameLimits = DEFAULT_LIMITS,
): string {
  const suffix = (extension ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  let base = collapseWhitespace(
    nfc(stripInvisible(title))
      .replace(/:\s+/g, " - ")
      .replace(/[\\/:*?"<>|]/g, "-"),
  );
  if (suffix && base.toLowerCase().endsWith(`.${suffix}`)) base = base.slice(0, base.length - suffix.length - 1);
  base = base.replace(/^[. ]+/, "");
  const tail = suffix ? `.${suffix}` : "";
  // At least room for "_" and one character, whatever limits a caller passes.
  const chars = Math.max(2, limits.maxChars - tail.length);
  const bytes = Math.max(2, limits.maxBytes - tail.length);
  // Cut and trimmed before the fallback and the reserved check, so neither a cut that ends in dots nor one that leaves "con"
  // gets past them.
  let name = fitted(base, chars, bytes) || fitted(fallback, chars, bytes) || "_";
  if (isReserved(name)) name = `_${fitted(name, chars - 1, bytes - 1)}`;
  return name + tail;
}
