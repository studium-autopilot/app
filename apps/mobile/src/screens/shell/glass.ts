import { Platform } from "react-native";
import { type Theme, withAlpha } from "../../ui/tokens";
import { floatSurface } from "./floatLook";

/** iOS 26 draws the bar as glass; before it, it gets the material the system bars had then. */
export const GLASS = Number.parseInt(String(Platform.Version), 10) >= 26;

/** How much of the surface colour the glass takes: what lies behind still moves in it, but no longer competes with what is on it. */
const TINT = 0.78;

/**
 * The tint of the bar's glass: the frontmost surface (a card in light, the slate above the cards in dark). Clear glass
 * would let a week box's colour or a row's words show through behind the tabs.
 */
export function glassTint({ colors, scheme }: Pick<Theme, "colors" | "scheme">): string {
  return withAlpha(floatSurface({ colors, scheme }), TINT);
}
