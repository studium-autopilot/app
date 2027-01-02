/**
 * A lecture's or date's state in a column half a day wide, where "inoffiziell" and "geändert" broke inside the word: the same
 * thing said shorter ("Raum neu", "inoff.: ab 14:30"), and without its "ab" before the time itself would be cut. Its spoken
 * label and its page keep the whole words.
 */
const SHORT: readonly (readonly [RegExp, string])[] = [
  [/zusätzlicher Termin/, "Zusatz"],
  [/geändert/, "neu"],
  [/inoffiziell/, "inoff."],
  [/geschätzt/, "gesch."],
];

export function shortState(label: string, fits: (text: string) => boolean): string {
  if (fits(label)) return label;
  const short = SHORT.reduce((text, [word, less]) => text.replace(word, less), label);
  const bare = short.replace(/: ab (?=\d)/, ": ");
  return !fits(short) && fits(bare) ? bare : short;
}
