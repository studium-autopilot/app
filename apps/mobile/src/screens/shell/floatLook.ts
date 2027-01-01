import { POSTER, SHADOW_BLACK, type Theme, withAlpha } from "../../ui/tokens";

type Look = Pick<Theme, "colors" | "scheme">;

/**
 * The surface of what floats over the pages beside ≡ (its glass's tint, the sync note, the Windows app's "Aktualisieren"): the
 * frontmost one, a card in light and the slate above the cards in dark, so it lifts off whatever lies under it.
 */
export function floatSurface({ colors, scheme }: Look): string {
  return scheme === "dark" ? colors.surface2 : colors.card;
}

/** ≡ over a poster (`Poster`): a light pane in the field with a white mark, not a disc of paper stuck on it. */
export const POSTER_MENU = { surface: withAlpha(POSTER.text, 0.18), mark: POSTER.text } as const;

/**
 * How dark a floating thing's shadow is: the text's ink in light, a deeper black in dark, where the lighter cards and week boxes
 * under it would swallow a soft one. One strength for ≡, what floats beside it and the iPad's panel.
 */
const SHADOW_INK = { light: 0.2, dark: 0.55 } as const;

/** How far it lifts: ≡ and the notes beside it sit low, the iPad's ≡ panel stands higher above the page. */
const LIFT = { button: { y: 2, light: 10, dark: 12 }, panel: { y: 6, light: 24, dark: 28 } } as const;

/** The soft shadow of what floats over the pages (Sync note). */
export function floatShadow({ colors, scheme }: Look, lift: keyof typeof LIFT = "button"): string {
  const { y, light, dark } = LIFT[lift];
  return scheme === "dark"
    ? `0 ${y}px ${dark}px ${withAlpha(SHADOW_BLACK, SHADOW_INK.dark)}`
    : `0 ${y}px ${light}px ${withAlpha(colors.text, SHADOW_INK.light)}`;
}
