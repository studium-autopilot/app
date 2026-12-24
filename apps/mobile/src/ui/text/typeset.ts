/**
 * Line breaks for the app's text (`Txt`). Soft hyphens in long German words at the points German hyphenation allows, from the
 * TeX patterns for the 1996 orthography (`hyphen`, Liang's algorithm: "Da-ten-ana-ly-se", "Jah-res-ab-schluss",
 * "Tu-to-ri-ums-blatt"). Rules of our own broke compounds one letter off ("Date-nanalyse", "Jahre-sab-schluss"); the
 * patterns cost about 470 KB of bytecode and build their table on first use. Only words of at least `MIN_WORD` letters:
 * shorter ones move to the next line whole.
 *
 * iOS hyphenates on its own too, with the rules of the phone's language: on an English iPhone "Tutorium-sblatt". Correct soft
 * hyphens at every syllable leave it fewer reasons to; where a break must be right (the week's narrow boxes), `syllables` lets
 * the caller set the lines itself.
 */
import createHyphenator from "hyphen/hyphen.js";
import GERMAN from "hyphen/patterns/de-1996.js";
import { lruCache } from "./lruCache";

const SOFT_HYPHEN = "­";
const MIN_WORD = 12;

let longWords: ((text: string) => string) | null = null;
let anyWord: ((text: string) => string) | null = null;

/** A long word, unless a word joiner follows it: `wholeWords` marks a word that moves to the next line whole that way. */
const LONG_WORD = new RegExp(`[A-Za-zÄÖÜäöüß]{${MIN_WORD},}(?![A-Za-zÄÖÜäöüß\u2060])`, "g");

const NO_BREAK_SPACE = String.fromCharCode(0xa0);
/** A module code (capitals, then a digit: "B180", "SQ100", "E371A") and the space after it. */
const CODE_SPACE = /(^|[^A-Za-z0-9])([A-Z]{1,4}[0-9][0-9A-Za-z_]{0,5}) (?=[^ ])/g;
/**
 * The space before a short number or letter that ends a name ("Übungsblatt 4", "Problem Set 3", "Teil B"), at the text's end or
 * before " · ": a line never starts with the "4" alone. Not before ":" or ",": "Faktor 14: Exposé einreichen" goes on after it, and
 * a month chip counts lines at its spaces, so a bound "Faktor 14:" made it fall back to a shorter name.
 */
const SHORT_END = / (?=(?:[0-9][0-9A-Za-z]?|[A-Z]{1,2})(?:$|[ ]·))/g;

/** The fewest letters a break leaves on either side: "Bu-/chungssätze", "Gleichungssyste-/me" read as a stray syllable. */
const MIN_SIDE = 3;

function hyphenateWord(word: string): string {
  longWords ??= createHyphenator(GERMAN, { minWordLength: MIN_WORD });
  const pieces = longWords(word).split(SOFT_HYPHEN);
  // The patterns allow two letters at either end; merge such an end piece into its neighbour.
  while (pieces.length > 1 && (pieces[0] ?? "").length < MIN_SIDE)
    pieces.splice(0, 2, `${pieces[0] ?? ""}${pieces[1] ?? ""}`);
  while (pieces.length > 1 && (pieces[pieces.length - 1] ?? "").length < MIN_SIDE)
    pieces.splice(-2, 2, `${pieces[pieces.length - 2] ?? ""}${pieces[pieces.length - 1] ?? ""}`);
  return pieces.join(SOFT_HYPHEN);
}

/**
 * The texts set last: `Txt` sets every text on each render, and Liang's patterns are slow on long ones (the licences, a module's
 * notes); a screen redrawn each minute set the same texts again. Bounded, so a long session doesn't keep every text it showed.
 */
const setTexts = lruCache<string>(500);

/**
 * Text as the app sets it: soft hyphens in long words, a module code bound to the word after it, so a line never ends on
 * "B180" with "Jahresabschluss" on the next, and a short closing number bound to the word before it ("Übungsblatt 4").
 * Nothing else changes.
 */
export function typeset(text: string): string {
  return setTexts.get(text, (raw) =>
    raw
      .replace(LONG_WORD, hyphenateWord)
      .replace(CODE_SPACE, `$1$2${NO_BREAK_SPACE}`)
      .replace(SHORT_END, NO_BREAK_SPACE),
  );
}

/** `text` with each module code on a line of its own, for a box too narrow for the code and the word bound to it. */
export function breakAfterCode(text: string): string {
  return text.replace(CODE_SPACE, "$1$2\n");
}

/**
 * A text's words as `typeset` sets them, split where a line may always break (a space, a line break, a tab): a module code and
 * the word after it are one ("B220 Marketing"), a long word keeps its soft hyphens.
 */
export function typesetWords(text: string): string[] {
  return typeset(text)
    .split(/[ \n\t]+/)
    .filter(Boolean);
}

/**
 * The pieces of a text no line break divides, as `typeset` sets it: its words, a long word cut after each soft hyphen (the
 * hyphen drawn at the cut counted with its piece), a module code with the word after it. A line narrower than the widest of
 * them breaks a word inside, so a place sets such a text where it has the room (`PageHead`: "Übungsblätter" beside "Auswählen"
 * at large text sizes broke "Üb|ung|sbl|ätter").
 */
export function unbreakable(text: string): string[] {
  return typesetWords(text).flatMap((word) =>
    word.split(SOFT_HYPHEN).map((piece, i, all) => (i < all.length - 1 ? `${piece}-` : piece)),
  );
}

/** A word's German syllables, for text that sets its own lines: "Datenanalyse" → ["Da", "ten", "ana", "ly", "se"]. */
export function syllables(word: string): string[] {
  anyWord ??= createHyphenator(GERMAN, { minWordLength: 4 });
  return anyWord(word).split(SOFT_HYPHEN);
}
