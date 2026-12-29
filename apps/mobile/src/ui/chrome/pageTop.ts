import { useNavigation } from "expo-router";
import { createContext, useContext, useEffect, useRef, useState, type RefObject } from "react";
import type { ScrollViewInstance } from "react-native";

/** How often ≡'s row of the open page was tapped (`useOpenFromMenu`). */
const PageTopContext = createContext(0);
export const PageTopProvider = PageTopContext.Provider;

/** Long enough for the native scroll view to get the prop before the scroll, which reads it only when it starts. */
const RISE_MS = 600;

/**
 * Brings the page in view back to `top` when ≡'s row of it is tapped; the pages under it keep their place. Returns the scroll
 * view's `scrollToOverflowEnabled`, on for this scroll alone: iOS rests a page at minus the safe area, which UIKit adds as an
 * adjustment, and React Native holds a scroll at the inset the page set itself, 0: the title stopped under the clock. Always on,
 * it would let Prüfungen scroll to an exam past the page's end.
 */
export function usePageTop(scroll: RefObject<ScrollViewInstance | null>, top: number): boolean {
  const tops = useContext(PageTopContext);
  const seen = useRef(tops);
  const navigation = useNavigation();
  // The tap it scrolls for, 0 for none: a tap during the last one's scroll starts another.
  const [rising, setRising] = useState(0);
  useEffect(() => {
    if (seen.current === tops) return;
    seen.current = tops;
    if (navigation.isFocused()) setRising(tops);
  }, [tops, navigation]);
  // Once the scroll view has the prop.
  useEffect(() => {
    if (!rising) return undefined;
    scroll.current?.scrollTo({ y: top, animated: true });
    const id = setTimeout(() => setRising(0), RISE_MS);
    return () => clearTimeout(id);
  }, [rising, scroll, top]);
  return rising !== 0;
}
