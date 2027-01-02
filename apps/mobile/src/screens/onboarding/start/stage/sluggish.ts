/** What is said again so soon is still the same picture, in ms: several parts of a movement speak for themselves. */
const SAME = 6;
/** A picture that comes this long after the one before it is late, in ms: the eye sees single pictures then. */
const LATE = 90;
/** Longer than that nothing moved in between, or the window was hidden. */
const PAUSE = 700;
/** So much waiting for late pictures is no hiccup, in ms: the screen can't keep up. */
const ENOUGH = 700;
/** Smooth movement makes up for waiting, and for more than its own length. */
const MENDS = 3;

/**
 * Hears of every picture of the ground as it goes out and says true once the student mostly waits for them. How fast a picture is
 * drawn says nothing about that: over a remote desktop it is drawn in 15 ms and then takes a quarter of a second to the screen, and
 * the page stands still meanwhile.
 */
export function lateness(): (now: number) => boolean {
  let last = Number.NEGATIVE_INFINITY;
  let waited = 0;
  return (now) => {
    const took = now - last;
    if (took < SAME) return waited >= ENOUGH;
    last = now;
    if (took > PAUSE) waited = 0;
    else waited = took >= LATE ? waited + took : Math.max(0, waited - MENDS * took);
    return waited >= ENOUGH;
  };
}
