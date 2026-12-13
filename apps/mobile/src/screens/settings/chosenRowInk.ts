import { over } from "../../ui/colour";
import type { Palette } from "../../ui/palette";

/**
 * An amber state word ("Aus", "Fehler") on the chosen row of Einstellungen' sidebar, ≥ 4.5:1 on that row's tint. The tint is a
 * see-through colour (`accentSoft`), and contrast needs the opaque one it gives on the card the sidebar sits on.
 */
export function chosenRowWarn(ink: (colour: string, background: string) => string, colors: Pick<Palette, "warn" | "accentSoft" | "card">): string {
  return ink(colors.warn, over(colors.accentSoft, colors.card));
}
