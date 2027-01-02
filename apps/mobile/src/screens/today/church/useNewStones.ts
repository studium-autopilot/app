import { useCallback, useEffect, useState } from "react";
import { STONES, type Stone } from "./stones";

/** At most this many stones fall; with more at once (a first sync), the others already lie. */
const MOST = 12;

/** What the wall shows, and the stones still to fall onto it: `seen` lay when the student last looked, `laid` lie now. */
export function newStones(seen: number, laid: number): { shown: number; falling: readonly Stone[] } {
  const shown = Math.min(laid, Math.max(seen, laid - MOST));
  // The spire is no block: it stands there once the others lie.
  return { shown, falling: STONES.slice(shown, laid).filter(({ part }) => part !== "spire") };
}

/** Credits earned since the card was last in front fall into place in view of the student; without motion they lie at once. */
export function useNewStones(laid: number, inFront: boolean, still: boolean) {
  const [seen, setSeen] = useState(laid);
  const { shown, falling } = newStones(still ? laid : seen, laid);
  const nothingFalls = falling.length === 0;
  useEffect(() => {
    if (nothingFalls) setSeen(laid);
  }, [nothingFalls, laid]);
  const onLanded = useCallback(() => setSeen(laid), [laid]);
  return { shown, falling: inFront ? falling : [], onLanded };
}
