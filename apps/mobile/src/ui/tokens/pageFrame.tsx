import { createContext, useContext, useMemo, type ReactNode } from "react";
import { SafeAreaInsetsContext, type EdgeInsets } from "react-native-safe-area-context";

/** The room a page has beside a sidebar or over the bar at a phone's bottom. */
export interface PageFrame {
  width: number;
  /** The page's own safe area: beside a sidebar it doesn't reach the window's left edge. */
  insets: EdgeInsets;
  /** Where a page's last row ends above the window's bottom edge, clear of the bar; 0 where nothing floats over the page. */
  clear: number;
  /** The window's, for a sheet opened from the page. */
  window: EdgeInsets;
}

const Frame = createContext<PageFrame | null>(null);
/** The page's room, or null where a page has the whole window. */
export const usePageFrame = () => useContext(Frame);

/** The width of the pane a page stands in, where two stand side by side (the Postfach); null for a page of its own. */
const PaneWidth = createContext<number | null>(null);
export const PaneWidthProvider = PaneWidth.Provider;
export const usePaneWidth = () => useContext(PaneWidth);

/** Gives the pages inside their own width and safe area, which `useLayout`, `useScreenRest` and every screen's insets then read. */
export function PageFrameProvider({ frame, children }: { frame: PageFrame; children: ReactNode }) {
  return (
    <Frame.Provider value={frame}>
      <SafeAreaInsetsContext.Provider value={frame.insets}>{children}</SafeAreaInsetsContext.Provider>
    </Frame.Provider>
  );
}

/** What is opened from a page but lies over the window, not in the page's room (a `Sheet`): it has the window's again. */
export function WindowFrame({ children }: { children: ReactNode }) {
  const frame = useContext(Frame);
  const content = useMemo(() => <PaneWidth.Provider value={null}>{children}</PaneWidth.Provider>, [children]);
  if (!frame) return content;
  return (
    <Frame.Provider value={null}>
      <SafeAreaInsetsContext.Provider value={frame.window}>{content}</SafeAreaInsetsContext.Provider>
    </Frame.Provider>
  );
}
