/** A picture that comes this long after the one before it is late, in ms: the eye sees single pictures then. */
const LATE = 90;
/** Longer than that nothing moved in between, or the window was hidden. */
const PAUSE = 700;
/** So many late ones in a row are no hiccup: the screen can't keep up. */
const ROW = 5;

/**
 * Hears of every picture of the ground as it goes out and says true once they keep coming late. How fast a picture is drawn says
 * nothing about that: over a remote desktop it is drawn in 15 ms and then takes a quarter of a second to the screen, and the page
 * stands still meanwhile.
 */
export function lateness(): (now: number) => boolean {
  let last = Number.NEGATIVE_INFINITY;
  let late = 0;
  return (now) => {
    const took = now - last;
    last = now;
    late = took >= LATE && took <= PAUSE ? late + 1 : 0;
    return late >= ROW;
  };
}
