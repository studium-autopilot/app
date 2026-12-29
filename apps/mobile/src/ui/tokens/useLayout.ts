import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layoutFor, paneLayout, type Layout } from "./layout";
import { usePaneWidth } from "./paneWidth";

export { REGULAR_WIDTH } from "./layout";
export { PaneWidthProvider } from "./paneWidth";

/** The layout of the page: its pane's where another stands beside it, else the window's. */
export function useLayout(): Layout {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pane = usePaneWidth();
  const layout = layoutFor(width, fontScale, Math.max(insets.left, insets.right));
  return pane === null ? layout : paneLayout(layout, pane);
}
