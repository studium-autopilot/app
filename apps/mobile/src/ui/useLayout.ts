import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layoutFor, type Layout } from "./layout";

export { layoutFor, REGULAR_WIDTH, type Layout } from "./layout";

export function useLayout(): Layout {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return layoutFor(width, fontScale, Math.max(insets.left, insets.right));
}
