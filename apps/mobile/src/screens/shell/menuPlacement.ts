import { SPACE } from "../../ui/tokens";
import { shownHeight, type RowSpan } from "./menuHeight";

/** Between the ≡ button and the list above it, and between the list and the safe area's edges. */
const MENU_GAP = SPACE.s;

/** Distances from the window's edges, in points. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Where the iPad's ≡ list stands, as distances from the window's right and bottom edges, the same ones ≡ is placed by. */
export interface MenuFrame {
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/**
 * The iPad's ≡ list: right above the button, its right edge on the button's, and inside the safe area whatever the window's
 * size; a list taller than the room above the button scrolls inside, in a panel that ends halfway through a line of text, so
 * that the half line says more follows (`shownHeight`, D120; `list.rows` from `menuRows` or `measuredRows`, `list.line` a line
 * of their labels). Placed from the same numbers
 * that place ≡ (`useNavBar`), in the window ≡ is drawn in, so it can't drift from the button. UIKit's popover placed itself and
 * once put the list's foot far above ≡ at mid-screen, with its fixed-height content centred in what was left and cut at both
 * ends (Philip, 18.11., Heute scrolled).
 */
export function menuPlacement(
  list: { width: number; rows: readonly RowSpan[]; line: number },
  window: { width: number; height: number },
  insets: Insets,
  button: { right: number; bottom: number; size: number },
): MenuFrame {
  const bottom = button.bottom + button.size + MENU_GAP;
  const room = window.height - insets.top - MENU_GAP - bottom;
  const width = window.width - insets.left - MENU_GAP - button.right;
  return {
    right: button.right,
    bottom,
    width: Math.max(0, Math.min(list.width, width)),
    height: Math.max(0, shownHeight(list.rows, room, list.line)),
  };
}
