import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";

/** How close two frames follow each other when nothing holds the screen up, in ms. */
const QUICK = 30;

/**
 * Once the thread that draws is free: three frames in a row came in time. What React hands over is put on the screen there, and
 * JavaScript hears nothing of how long that takes; a motion begun meanwhile would stand still or skip its beginning.
 */
export function calm(limitMs: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => resolve();
    scheduleOnUI(() => {
      "worklet";
      const until = performance.now() + limitMs;
      let last = performance.now();
      let good = 0;
      const look = () => {
        const now = performance.now();
        good = now - last < QUICK ? good + 1 : 0;
        last = now;
        if (good >= 3 || now > until) scheduleOnRN(done);
        else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
  });
}
