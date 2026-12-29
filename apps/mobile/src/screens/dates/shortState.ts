/**
 * A lecture's or date's state in a column half a day wide, where "inoffiziell" and "geändert" broke inside the word: the same
 * thing said shorter ("Raum neu", "inoff.: ab 14:30"). Its spoken label and its page keep the whole words.
 */
const SHORT: readonly (readonly [RegExp, string])[] = [
  [/zusätzlicher Termin/, "Zusatz"],
  [/geändert/, "neu"],
  [/inoffiziell/, "inoff."],
  [/geschätzt/, "gesch."],
];

export function shortState(label: string, fits: (text: string) => boolean): string {
  return fits(label) ? label : SHORT.reduce((text, [word, short]) => text.replace(word, short), label);
}
