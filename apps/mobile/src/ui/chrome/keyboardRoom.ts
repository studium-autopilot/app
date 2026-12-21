/**
 * Whether the room a keyboard left under a page has outstayed it: the scroll view holds more bottom inset (`inset`) than the
 * page sets (`own`) while no keyboard of this app is up (`keyboard`: one of its fields has focus). React Native's keyboard
 * adjustment (`automaticallyAdjustKeyboardInsets`) sets that room on every keyboard-aware page on any keyboard's frame change
 * and takes it back only on a later one that ends below the page; a keyboard that left without one (most likely TestFlight's
 * feedback field, typed in over Heute at 16:01) left Heute scrolling 760 pt into empty page (Philip's shot, 18.11. 16:08).
 */
export function staleKeyboardRoom(input: { inset: number; own: number; keyboard: boolean }): boolean {
  return !input.keyboard && input.inset > input.own + 1;
}

/** The page's own bottom inset alternates between 0 and this, so React Native sets it on the scroll view again. */
const NUDGE = 0.01;

/**
 * The page's inset after a nudge: the other value than the one committed (`committed`), never a toggle of the pending one, so
 * two nudges in one batch set the same value instead of cancelling out.
 */
export function nudgedInset(committed: number): number {
  return committed === 0 ? NUDGE : 0;
}

/** How a page or sheet with fields makes room for the keyboard on this platform (`KeyboardPadding`): Android's only. */
export function keyboardAvoidance(platform: string, active: boolean): "padding" | null {
  return platform === "android" && active ? "padding" : null;
}
