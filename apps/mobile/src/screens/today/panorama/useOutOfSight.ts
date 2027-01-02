import { useEffect, useState, type MutableRefObject } from "react";

/** What a page calls as it scrolls, with how far (`Screen.onScroll`). */
export type Scrolled = MutableRefObject<((offset: number) => void) | null>;

/** Whether the page has scrolled its first block, `height` points high, off the screen: nothing in it needs to move there. */
export function useOutOfSight(scrolled: Scrolled, height: number): boolean {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    scrolled.current = (offset) => setGone(offset > height);
    return () => {
      scrolled.current = null;
    };
  }, [scrolled, height]);
  return gone;
}
