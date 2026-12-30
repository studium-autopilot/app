/**
 * The poster: a page or panel that is one saturated field with one picture and one sentence, for the few moments that should feel
 * like opening something (Philip, 29.12.: "break out of the restrictive and lame design"). The field is the app icon's cobalt turned
 * up, the same in light and dark and in both colour sets, because it is the brand's and not the page's. On it the paper's roles
 * swap: words are white, the main button is a white slab with cobalt words.
 */
import { withAlpha } from "./colour";
import { POSTER, type Palette } from "./palette";
import type { Theme } from "./theme";

export const POSTER_FIELD = `linear-gradient(170deg, ${POSTER.field[0]}, ${POSTER.field[1]} 55%, ${POSTER.field[2]})`;

/** Smaller, a picture is a smudge over the words: it goes, and the words have the room. */
const LEAST_ART = 150;
/** The side of the square a poster's picture gets in the room its words leave; 0: no picture. */
export function artSize(room: { width: number; height: number }): number {
  const size = Math.floor(Math.min(room.width, room.height));
  return size >= LEAST_ART ? size : 0;
}

const COLOURS: Partial<Palette> = {
  bg: POSTER.field[1],
  text: POSTER.text,
  muted: POSTER.muted,
  faint: POSTER.muted,
  accent: POSTER.text,
  onAccent: POSTER.field[1],
  accentText: POSTER.text,
  accentSoft: withAlpha(POSTER.text, 0.16),
  borderStrong: withAlpha(POSTER.text, 0.5),
};

/** `theme` as the parts on a poster see it, so a head, a button or a text needs no second look of its own. */
export const posterTheme = (theme: Theme): Theme => ({ ...theme, colors: { ...theme.colors, ...COLOURS } });
