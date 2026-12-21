import { useHeaderHeight } from "expo-router/react-navigation";
import { useState } from "react";
import { useWindowDimensions, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { screenRest } from "./layout";

/**
 * The height from the top of a view to the bottom of the screen while the page is at rest: a card that gets exactly that ends
 * at the screen's edge instead of leaving a band of empty page below (the Kalender's month on a wide iPad). The view's place
 * comes from its layout in the page; what lies above the page (status bar, the expanded large title) from the native stack,
 * which measures it. The stack reports other heights while the large title collapses or stretches under the finger (pulling
 * down makes it taller), so the value is frozen when the student first drags the page: otherwise the card changes height while
 * scrolling. A new window size measures again.
 */
export function useScreenRest(active: boolean) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const header = useHeaderHeight();
  const key = `${width}x${height}`;
  const [frozen, setFrozen] = useState<{ key: string; header: number } | null>(null);
  const [y, setY] = useState<number | null>(null);
  const measure = (e: LayoutChangeEvent) => setY(e.nativeEvent.layout.y);
  const freeze = () => setFrozen((old) => (old?.key === key ? old : { key, header }));
  const restHeader = frozen?.key === key ? frozen.header : header;
  // A page without the native header starts under the status bar, and the stack reports 0 for it.
  const top = Math.max(restHeader, insets.top);
  const value = active && y !== null ? screenRest({ height, top, y, safeBottom: insets.bottom }) : null;
  return { measure, freeze, value };
}
