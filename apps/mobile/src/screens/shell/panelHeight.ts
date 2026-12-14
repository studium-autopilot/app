/**
 * Unfolding or folding the modules in the iPad's ≡ panel: how long the panel takes to grow or shrink to its new height. SwiftUI
 * moves the rows in the same time and on the same curve (`.easeOut`, which `Easing.bezier(0, 0, 0.58, 1)` is in React Native),
 * so the rows under the Module row stay where they are while the panel's top moves (`usePanelHeight`).
 */
export const UNFOLD_MS = 250;

/** The panel's height: the one it stands at or moves to, and whether it is moving there. */
export interface HeightMotion {
  target: number;
  moving: boolean;
}

/**
 * The panel's height after its frame asked for `target`: where `animate`, a new height is moved to (from where it stands, or from
 * where a move still under way has got to), else taken at once, in the same frame as the rows that asked for it. Unchanged, the
 * same object, so a render can tell nothing moved.
 */
export function heightMotion(was: HeightMotion, target: number, animate: boolean): HeightMotion {
  if (!animate) return was.target === target && !was.moving ? was : { target, moving: false };
  return was.target === target ? was : { target, moving: true };
}
