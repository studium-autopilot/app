import { scheduleOnUI } from "react-native-worklets";
import { ACTS } from "./rehearsed";
import type { World } from "./useWorld";

/** How long after each other the coming pictures are drawn, and how long the road has to lie still before one, in ms. */
const ACT = 150;
const QUIET = 420;

/**
 * Draws what comes later once, where nobody sees it, while the student is still reading: the first time takes the graphics chip
 * and the script engine several frames, which would be the first ones after a tap. Only while nothing moves and no finger is
 * down: drawn during the first push it was itself the stutter.
 */
export function rehearse(world: World): void {
  const { act, ahead, aside, down, boxes, cam } = world;
  scheduleOnUI(() => {
    "worklet";
    let next = 1;
    let at = Number.NaN;
    let since = performance.now();
    const look = () => {
      const now = performance.now();
      const place = ahead.value + aside.value * 7 + cam.ty.value + cam.py.value + Math.min(3, boxes.value);
      if (place !== at || down.value > 0) {
        at = place;
        since = now;
        act.value = 0;
      } else if (now - since > QUIET) {
        act.value = next > ACTS ? 0 : next;
        next += 1;
        since = now - QUIET + ACT;
      }
      if (next <= ACTS + 1) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}
