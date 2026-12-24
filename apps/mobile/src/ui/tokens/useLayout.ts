import { createContext, useContext } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layoutFor, paneLayout, type Layout } from "./layout";

export { REGULAR_WIDTH } from "./layout";

/** The width of the pane a page stands in, where two stand side by side (the Postfach); null for a page of its own. */
const PaneWidth = createContext<number | null>(null);
export const PaneWidthProvider = PaneWidth.Provider;

export function useLayout(): Layout {
  const pane = useContext(PaneWidth);
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const layout = layoutFor(width, fontScale, Math.max(insets.left, insets.right));
  return pane === null ? layout : paneLayout(layout, pane);
}
