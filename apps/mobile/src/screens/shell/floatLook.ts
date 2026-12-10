import { withAlpha } from "../../ui/colour";
import type { Theme } from "../../ui/theme";

type Look = Pick<Theme, "colors" | "scheme">;

/**
 * The surface of what floats over the pages beside ≡ (its glass's tint, the sync note, the Windows app's "Aktualisieren"): the
 * frontmost one, a card in light and the slate above the cards in dark, so it lifts off whatever lies under it.
 */
export function floatSurface({ colors, scheme }: Look): string {
  return scheme === "dark" ? colors.surface2 : colors.card;
}

/**
 * ≡'s soft shadow, which what floats beside it shares (docs/design.md › Navigation, Sync note). In dark a deeper black: the
 * lighter cards and week boxes under it would swallow a soft one.
 */
export function floatShadow({ colors, scheme }: Look): string {
  return scheme === "dark" ? `0 2px 12px ${withAlpha("#000000", 0.55)}` : `0 2px 10px ${withAlpha(colors.text, 0.2)}`;
}
