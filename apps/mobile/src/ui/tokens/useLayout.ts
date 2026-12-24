import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layoutFor, paneLayout, type Layout } from "./layout";
import { usePageFrame, usePaneWidth } from "./pageFrame";

export { REGULAR_WIDTH } from "./layout";
export { PaneWidthProvider } from "./pageFrame";

/** The layout of the page: its own room where something stands beside it (`PageFrame`, a pane), else the window's. */
export function useLayout(): Layout {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const frame = usePageFrame();
  const pane = usePaneWidth();
  const layout = layoutFor(width, fontScale, Math.max(insets.left, insets.right), frame?.width);
  return pane === null ? layout : paneLayout(layout, pane);
}
