/** Whether the ≡ list is open, and the layout (`regular`) the window had when this was last decided. */
export interface MenuOpen {
  regular: boolean;
  open: boolean;
}

/**
 * The list's state in the window's layout now: open only in the layout it was opened in. A window that turns from regular to
 * compact width (or back) closes it for good, so the other form never pops up by itself, nor the first again when the window
 * turns back (Stage Manager, 18.11.: a resize round-trip brought the closed panel back).
 */
export function menuOpenIn(state: MenuOpen, regular: boolean): MenuOpen {
  return state.regular === regular ? state : { regular, open: false };
}
