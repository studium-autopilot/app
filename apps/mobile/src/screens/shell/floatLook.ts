import { SHADOW_BLACK, type Theme, withAlpha } from "../../ui/tokens";

type Look = Pick<Theme, "colors" | "scheme">;

/**
 * The surface of what floats over the pages (the tint of the bar's glass, the sync note, the Windows app's "Aktualisieren"): the
 * frontmost one, a card in light and the slate above the cards in dark, so it lifts off whatever lies under it.
 */
export function floatSurface({ colors, scheme }: Look): string {
  return scheme === "dark" ? colors.surface2 : colors.card;
}

/**
 * How dark a floating thing's shadow is: the text's ink in light, a deeper black in dark, where the lighter cards and week boxes
 * under it would swallow a soft one. One strength for the bar and what floats over it.
 */
const SHADOW_INK = { light: 0.2, dark: 0.55 } as const;

/** The soft shadow of what floats over the pages: it sits low above them. */
export function floatShadow({ colors, scheme }: Look): string {
  return scheme === "dark"
    ? `0 2px 12px ${withAlpha(SHADOW_BLACK, SHADOW_INK.dark)}`
    : `0 2px 10px ${withAlpha(colors.text, SHADOW_INK.light)}`;
}
