import { wholeWords } from "../text/keep";
import { textWidth } from "../text/textWidth";
import { boxLines } from "./boxLines";

/** The widths are estimates: a word counts as fitting a little before the cell's edge. */
const SPARE = 0.95;

/**
 * A name for a narrow cell, broken only where the app says so. iOS breaks a word that holds soft hyphens by the rules of the
 * phone's language, not at the soft hyphens: on an English iPad "Datenanal-yse" and "Profilbildungsbere-ich". So a word that fits
 * the cell moves to the next line whole, and a wider one is set in its German pieces on lines of their own. `width` is the cell's
 * room in points at 12 pt text.
 */
export function cellText(text: string, width: number): string {
  const room = width * SPARE;
  const fits = (words: string) => textWidth(words) <= room;
  const set = text
    .split(" ")
    .map((word) => (fits(word) ? word : boxLines(word, room, "regular").join("\n")))
    .join(" ");
  // `Txt` binds a short last word to the one before ("Makroökonomik I"); where the two are wider than the cell, that broke "I|I".
  return wholeWords(set.replace(/(\S+) (\S{1,3})$/, (pair, word, end) => (fits(pair) ? pair : `${word}\n${end}`)));
}
