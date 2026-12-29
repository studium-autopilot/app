import { createContext, useContext } from "react";

/** The width of the pane a page stands in, where two stand side by side (the Postfach); null for a page with the whole window. */
const PaneWidth = createContext<number | null>(null);
export const PaneWidthProvider = PaneWidth.Provider;
export const usePaneWidth = () => useContext(PaneWidth);
