import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pageFoot, type Frame } from "../world/shots";
import { namesTop } from "./place";

/** Text larger than this needs the page's room for itself. */
const LARGE = 1.3;
/** An iPad, or a window as large, both ways: a phone on its side is wide, but has no room over the road. */
const WIDE = 700;

/** The page's own measures, the same object for as long as they are. */
export function useFrame(): Frame {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const large = fontScale > LARGE;
  return useMemo(() => {
    const top = Math.max(insets.top, 12);
    const wide = width >= WIDE && height >= WIDE;
    return { width, height, top, bottom: pageFoot(insets.bottom), large, wide, names: namesTop({ top, wide, width }) };
  }, [width, height, insets.top, insets.bottom, large]);
}
