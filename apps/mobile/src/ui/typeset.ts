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

function hyphenateWord(word: string): string {
  longWords ??= createHyphenator(GERMAN, { minWordLength: MIN_WORD });
  return longWords(word);
}

/**
 * The texts set last: `Txt` sets every text on each render, and Liang's patterns are slow on long ones (the licences, a module's
 * notes); a screen redrawn each minute set the same texts again. Bounded, so a long session doesn't keep every text it showed.
 */
const setTexts = lruCache<string>(500);

/**
 * Text as the app sets it: soft hyphens in long words, and a module code bound to the word after it, so a line never ends
 * on "B180" with "Jahresabschluss" on the next. Nothing else changes.
 */
export function typeset(text: string): string {
  return setTexts.get(text, (raw) => raw.replace(LONG_WORD, hyphenateWord).replace(CODE_SPACE, `$1$2${NO_BREAK_SPACE}`));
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
  return typesetWords(text).flatMap((word) => word.split(SOFT_HYPHEN).map((piece, i, all) => (i < all.length - 1 ? `${piece}-` : piece)));
}

/** A word's German syllables, for text that sets its own lines: "Datenanalyse" → ["Da", "ten", "ana", "ly", "se"]. */
export function syllables(word: string): string[] {
  anyWord ??= createHyphenator(GERMAN, { minWordLength: 4 });
  return anyWord(word).split(SOFT_HYPHEN);
}
