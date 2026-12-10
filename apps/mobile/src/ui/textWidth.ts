/**
 * How wide a line is, estimated per letter: the week's boxes set their own lines, and one average letter width for every text
 * made "Mikro II" as wide as "Mathebuch" (an i is a quarter of an m). The system face's (SF Pro) advances are SF Pro Text's,
 * rounded, in em; semibold and bold run a little wider. The display serif's (`displayWidth`) were measured from the app's own
 * font file, which iOS and the web harness both draw. A line drawn by `Txt fit` may shrink a little where the estimate is short
 * (`SHRINK`), so it needn't be exact.
 */
export type Face = "regular" | "semibold" | "bold";

const WEIGHT: Readonly<Record<Face, number>> = { regular: 1, semibold: 1.04, bold: 1.07 };

const NO_BREAK_SPACE = String.fromCharCode(0xa0);
/** Soft hyphens and word joiners take no room. */
const INVISIBLE = new Set([String.fromCharCode(0xad), String.fromCharCode(0x2060)]);

/** Letters by width, in em; what is not listed counts as an average lower-case letter. */
const SANS: ReadonlyArray<readonly [string, number]> = [
  [`iljI|!.,:;'’ ${NO_BREAK_SPACE}`, 0.26],
  ["ftr()[]/", 0.36],
  ["-‐–", 0.42],
  ["sJzxcekvy", 0.53],
  ["abdghnopquäöüßL0123456789", 0.59],
  ["FTZPSEBRXYKVAÄ&", 0.64],
  ["CDGHNOÖQUÜ", 0.72],
  ["mwMW®", 0.86],
];

/**
 * Vollkorn LF Medium (`DISPLAY_FONT`), measured in Chromium (canvas `measureText`, 22.11.); phrases run 0–2 % wide of it ("Gute
 * Nacht, Alexandra" 10.14 em, estimated 10.28), so a line planned to fit isn't wrapped by the font. An accented letter is as wide
 * as its letter in this font ("Å" as "A", "ş" as "s"), so `displayWidth` reads it as that; listed are the letters no accent
 * makes ("Ø", "Ł", "Æ").
 */
const SERIF: ReadonlyArray<readonly [string, number]> = [
  [` ${NO_BREAK_SPACE}`, 0.2],
  [".,'’", 0.25],
  ["ijlıł", 0.31],
  ["ftIJ1", 0.36],
  ["-rsc", 0.44],
  ["aegz2357", 0.51],
  ["bkoøðqvxyS689", 0.55],
  ["dđhnpußEFLŁPTZ04", 0.6],
  ["BCRUVXY", 0.67],
  ["K", 0.7],
  ["ADĐÐGNOØQæẞ", 0.74],
  ["H", 0.77],
  ["wœ", 0.8],
  ["mMÆ", 0.92],
  ["WŒ", 1],
];

const table = (advances: ReadonlyArray<readonly [string, number]>) =>
  new Map<string, number>(advances.flatMap(([letters, em]) => [...letters].map((letter) => [letter, em] as const)));

const SANS_EM = table(SANS);
const SERIF_EM = table(SERIF);

/** `text`'s width in em by `advance`, a letter it doesn't list counting as `average`. */
function ems(text: string, advance: ReadonlyMap<string, number>, average: number): number {
  let em = 0;
  for (const letter of text) {
    if (INVISIBLE.has(letter)) continue;
    em += advance.get(letter) ?? average;
  }
  return em;
}

/** The width in points of `text` set at `size` points (12, the week's boxes) in `face`. */
export function textWidth(text: string, face: Face = "regular", size = 12): number {
  return ems(text, SANS_EM, 0.57) * size * WEIGHT[face];
}

/** The width in points of `text` in the display serif at `size` points (Heute's greeting); an accent takes no room of its own. */
export function displayWidth(text: string, size: number): number {
  return ems(text.normalize("NFD").replace(/\p{M}/gu, ""), SERIF_EM, 0.6) * size;
}

/** The most a box's line may shrink to fit where the estimate was short: unseen, unlike half a size. */
export const SHRINK = 0.88;

/**
 * As far over its width as a line's estimate may run and the line still be drawn at the box's size to the eye: the estimate runs
 * about 2 % wide of SF Pro, and a line shrunk to 94 % passes. A room 11 % over came out at 92 % on the Mac ("Hörsaal 24" on an
 * iPhone; "Neue Aula, Hörsaal 9" beside a pill, review 17.11.).
 */
export const UNSEEN = 0.92;
