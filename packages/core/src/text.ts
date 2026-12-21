/**
 * Plain-text hygiene for anything that comes from outside (central data, ILIAS, Alma, imports). The UI renders plain text and
 * never turns text into links, so Markdown or HTML escaping is not needed; invisible and direction-changing characters are.
 */

// Control characters (except tab and newline), zero-width characters, bidi marks, overrides and isolates (the Arabic letter mark
// too), BOM and Unicode tag characters, variation selectors (they carry hidden text after an emoji), and the fillers and format
// characters that render as nothing: soft hyphen, combining grapheme joiner, Hangul and Khmer fillers, Mongolian selectors,
// interlinear annotation, shorthand and musical format controls. As code points, so the source holds no invisible characters.
const INVISIBLE_RANGES: readonly (readonly [number, number])[] = [
  [0x00, 0x08],
  [0x0b, 0x1f],
  [0x7f, 0x9f],
  [0xad, 0xad],
  [0x34f, 0x34f],
  [0x61c, 0x61c],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180b, 0x180f],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x206f],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xfeff, 0xfeff],
  [0xffa0, 0xffa0],
  [0xfff9, 0xfffb],
  [0x1bca0, 0x1bca3],
  [0x1d173, 0x1d17a],
  [0xe0000, 0xe007f],
  [0xe0100, 0xe01ef],
];
const codePoint = (value: number) => `\\u{${value.toString(16)}}`;
const INVISIBLE_CLASS = `[${INVISIBLE_RANGES.map(([from, to]) => `${codePoint(from)}-${codePoint(to)}`).join("")}]`;
const INVISIBLE = new RegExp(INVISIBLE_CLASS, "gu");
const HAS_INVISIBLE = new RegExp(INVISIBLE_CLASS, "u");

export function stripInvisible(value: string): string {
  return value.replace(INVISIBLE, "");
}

/** True when `stripInvisible` would change `value`: lets hot paths skip work on the many strings that hold none. */
export function hasInvisible(value: string): boolean {
  return HAS_INVISIBLE.test(value);
}

/** NFC, where the engine supports it (Hermes without Intl may not). */
export function nfc(value: string): string {
  return typeof value.normalize === "function" ? value.normalize("NFC") : value;
}

/**
 * NFKC, where the engine supports it: compatibility forms folded to their plain ones (fullwidth letters and punctuation, "․",
 * ligatures, "²"), as a URL parser folds a host name. Not for text a student reads: it turns "R²" into "R2".
 */
export function nfkc(value: string): string {
  return typeof value.normalize === "function" ? value.normalize("NFKC") : value;
}

export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** The standard cleanup for a single-line text from outside. */
export function cleanLine(value: string): string {
  return collapseWhitespace(nfc(stripInvisible(value)));
}

/** Multi-line text from outside: invisible characters removed, line breaks kept, runs of spaces collapsed. */
export function cleanText(value: string): string {
  // Line breaks first: a lone CR is a control character, and stripping it would join two lines.
  return nfc(stripInvisible(value.replace(/\r\n?/g, "\n")))
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Cuts at a word boundary and adds "…" when longer than `max` characters. */
export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  let cut = value.slice(0, max - 1);
  // Never end on the first half of a surrogate pair: a cut emoji renders as a replacement character.
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd() + "…";
}

/**
 * UTF-8 bytes of a string as an encoder writes it: a surrogate pair is four bytes, a lone surrogate becomes U+FFFD, three. By code
 * unit, which is several times faster than iterating code points on long texts. The one count for every byte cap (a tool result,
 * a sent deck's text, an agent card's segment, a file name).
 */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code < 0xdc00 && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/** Lower case without diacritics, as the search indexes fold words ("Übung" → "ubung"). */
export function foldForSearch(text: string): string {
  const decomposed = typeof text.normalize === "function" ? text.normalize("NFD") : text;
  return decomposed.replace(/\p{M}/gu, "").toLowerCase();
}

/** Comparison key for titles: lower case, umlauts kept, punctuation and whitespace folded. */
export function titleKey(value: string): string {
  return cleanLine(value)
    .toLowerCase()
    .replace(/[‐-―]/g, "-")
    .replace(/&/g, " und ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
