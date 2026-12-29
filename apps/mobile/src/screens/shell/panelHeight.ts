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
 * where a move still under way has got to) once the list as drawn holds the new rows (`listed`), else taken at once, in the same
 * frame as the rows that asked for it. SwiftUI draws the new rows a few frames after React has them: a panel that moved at once
 * grew round the old rows, with bare glass at its foot (simulator, 14.12.). Unchanged, the same object, so a render can tell
 * nothing moved.
 */
export function heightMotion(was: HeightMotion, target: number, animate: boolean, listed = true): HeightMotion {
  if (!animate) return was.target === target && !was.moving ? was : { target, moving: false };
  return was.target === target || !listed ? was : { target, moving: true };
}

/**
 * The height the panel shows for `motion`: the moving value while it moves, else the height it stands at, which while it waits
 * for the new rows is the old one, not the one asked for. Showing that one put the new height round the old rows for a frame,
 * before the move started back from the old height (simulator, 14.12.).
 */
export function shownPanelHeight<Moving>(motion: HeightMotion, moving: Moving): number | Moving {
  return motion.moving ? moving : motion.target;
}
