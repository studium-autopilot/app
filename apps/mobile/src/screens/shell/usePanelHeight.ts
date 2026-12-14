import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";
import { heightMotion, UNFOLD_MS, type HeightMotion } from "./panelHeight";

/** SwiftUI's `.easeOut`, the curve the list's rows move on (`UNFOLD_MS`). */
const UNFOLD_EASING = Easing.bezier(0, 0, 0.58, 1);

/**
 * The iPad panel's height for a frame `target` pt high: the target itself while it stands, an animated value while it moves to a
 * new one (`heightMotion`). The move starts from the height the panel showed, once the list as drawn holds the new rows
 * (`listed`), so the rows and the panel move together; without `animate` (Reduce Motion, or while the panel still grows out of ≡)
 * the new height comes in the frame of the new rows. Height is layout, which the native driver can't move, so the move runs on the
 * JS driver.
 */
export function usePanelHeight(target: number, animate: boolean, listed: boolean): number | Animated.Value {
  const [value] = useState(() => new Animated.Value(target));
  const [motion, setMotion] = useState<HeightMotion>({ target, moving: false });
  const next = heightMotion(motion, target, animate, listed);
  if (next !== motion) {
    // At rest the value is attached to nothing (the style holds the number), so setting it here changes nothing on screen: it is
    // where the move starts once the style takes it.
    if (next.moving && !motion.moving) value.setValue(motion.target);
    setMotion(next);
  }
  useEffect(() => {
    if (!next.moving) return undefined;
    const move = Animated.timing(value, { toValue: next.target, duration: UNFOLD_MS, easing: UNFOLD_EASING, useNativeDriver: false });
    move.start(({ finished }) => {
      if (finished) setMotion((was) => (was.target === next.target ? { target: was.target, moving: false } : was));
    });
    // A new target while it moves: this move stops where it got to, and the next starts from there.
    return () => move.stop();
  }, [next.moving, next.target, value]);
  // While it waits for the new rows, the height it stands at, not the one asked for: that one came a frame early, round the old
  // rows (simulator, 14.12.).
  return next.moving ? value : next.target;
}
