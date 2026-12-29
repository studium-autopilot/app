/**
 * A tile's colours, the same for an iPad's tile (`Tile`) and a phone's (`MiniTile`). The app's own set says the category: the
 * top edge its framing line (`edgeColour`), the label and the bar its colour; the one tile where something waits is amber all
 * round on amber's soft tint.
 *
 * The Obsidian set has the template's tile (`.eba-kachel`): the top edge in the text colour, the label muted, the bar in the
 * progress colour. Only the deadline's tile speaks in colour, an amber edge and label, and where something waits a trace of
 * amber on the card (`OBSIDIAN_TILE_TINT`).
 */
import { mix } from "./colour";
import { OBSIDIAN_TILE_TINT } from "./obsidianPalette";
import type { PageColours } from "./pageColours";
import type { Category, Theme } from "./theme";

export interface TileColours {
  background: string;
  border: string;
  /** The top edge. */
  edge: string;
  /** The label's colour; null: the muted text. */
  label: string | null;
  /** The bar's fill; undefined: the progress colour. */
  bar: string | undefined;
}

/** `page`: a tile of a page with a colour of its own (`pageColours`), in both sets; one where something waits stays amber. */
export function tileColours(theme: Theme, category: Category, tinted: boolean, page?: PageColours): TileColours {
  const { colors } = theme;
  if (page && !tinted)
    return { background: colors.card, border: colors.frame, edge: page.mark, label: page.text, bar: page.mark };
  if (theme.colourSet === "obsidian") {
    const amber = tinted || category === "deadline";
    const background = tinted ? mix(colors.warnBar, colors.card, OBSIDIAN_TILE_TINT) : colors.card;
    return {
      background,
      border: colors.frame,
      edge: amber ? colors.warnBar : colors.text,
      label: amber ? theme.ink(colors.warn, background) : null,
      bar: undefined,
    };
  }
  const colour = tinted ? colors.warn : theme.categories[category];
  return {
    background: tinted ? theme.tint(colors.warn, "soft", colors.card) : colors.card,
    border: tinted ? colors.warn : colors.frame,
    // The edge only says which kind of tile this is; the label under it says it in the full colour. The one tile where
    // something waits keeps its amber whole.
    edge: tinted ? colors.warn : theme.edgeColour(colour),
    label: category === "neutral" && !tinted ? null : colour,
    bar: category === "neutral" ? undefined : theme.categories[category],
  };
}
