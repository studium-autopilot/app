import { createContext, useContext } from "react";

/** One of the pages that share a tab: its name in the title's line. */
export interface TabTitle {
  label: string;
  open: boolean;
  onPress: () => void;
}

/** What the open tab adds to the head of its own page (`PageHead`); nothing beside a sidebar, which names every page. */
export interface TabHead {
  /** Both pages of a tab two share. */
  titles: readonly TabTitle[] | null;
  /** The bar doesn't name the page, another one lists it: its head has the way back there. */
  listed: boolean;
}

const TabHeadContext = createContext<TabHead>({ titles: null, listed: false });
export const TabHeadProvider = TabHeadContext.Provider;
export const useTabHead = () => useContext(TabHeadContext);

/** How often the open tab was tapped once more at its own page: the page then goes to its top. */
const PageTopContext = createContext(0);
export const PageTopProvider = PageTopContext.Provider;
export const usePageTop = () => useContext(PageTopContext);
