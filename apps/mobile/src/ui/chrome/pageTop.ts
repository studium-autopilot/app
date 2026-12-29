import { useNavigation } from "expo-router";
import { createContext, useContext, useEffect, useRef, type RefObject } from "react";
import type { ScrollViewInstance } from "react-native";

/** How often ≡'s row of the open page was tapped (`useOpenFromMenu`). */
const PageTopContext = createContext(0);
export const PageTopProvider = PageTopContext.Provider;

/** Brings the page in view back to `top` when ≡'s row of it is tapped; the pages under it keep their place. */
export function usePageTop(scroll: RefObject<ScrollViewInstance | null>, top: number): void {
  const tops = useContext(PageTopContext);
  const seen = useRef(tops);
  const navigation = useNavigation();
  useEffect(() => {
    if (seen.current === tops) return;
    seen.current = tops;
    if (navigation.isFocused()) scroll.current?.scrollTo({ y: top, animated: true });
  }, [tops, navigation, scroll, top]);
}
