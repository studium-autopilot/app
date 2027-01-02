import { useCallback, useEffect, useState } from "react";

/**
 * The student walks up to a better grade in view of whoever looks; a grade that got worse is never walked down to: they simply
 * stand there. `from` is where they stand until they arrive.
 */
export function useWalk(to: number, inFront: boolean, still: boolean): { from: number; onArrived: () => void } {
  const [seen, setSeen] = useState(to);
  const walks = to > seen && !still;
  useEffect(() => {
    if (!walks) setSeen(to);
  }, [walks, to]);
  const onArrived = useCallback(() => {
    if (inFront) setSeen(to);
  }, [inFront, to]);
  return { from: walks ? seen : to, onArrived };
}
