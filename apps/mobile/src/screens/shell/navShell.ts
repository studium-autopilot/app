import { createContext, useContext, useMemo } from "react";
import { BAR_VERSION, BARS, listedOn, markedTab, pagesOf, type BarVersion } from "../../runtime/bars";
import { openTabPage } from "../../runtime/navigation";
import { pageOfTab, type Tab } from "../../runtime/pages";
import type { TabHead } from "../../ui";
import { isFive, type NavForm } from "./navForm";

/** What the pages read of the way around the app that the layout draws (`usePagesNav`). */
export interface NavShell {
  form: NavForm;
  version: BarVersion;
  /** The app doesn't have the student's programme yet. */
  other: boolean;
  /** How often each tab was tapped once more at its own page. */
  tops: Readonly<Partial<Record<Tab, number>>>;
}

const NavShellContext = createContext<NavShell>({ form: "bar", version: BAR_VERSION, other: false, tops: {} });
export const NavShellProvider = NavShellContext.Provider;
export const useNavShell = () => useContext(NavShellContext);

/** The version whose five tabs show, or null beside a sidebar, which names every page. */
export function useFiveTabs(): BarVersion | null {
  const { form, version } = useNavShell();
  return isFive(form) ? version : null;
}

/** The pages listed on top of Einstellungen while the five tabs show, with that page's title; null beside a sidebar. */
export function useListedPages(): { title: string; pages: readonly Tab[] } | null {
  const five = useFiveTabs();
  const { other } = useNavShell();
  if (!five) return null;
  const { title, pages } = BARS[five].list;
  return { title, pages: pagesOf(pages, other) };
}

/** What a tab adds to the head of its own page. */
export function useTabHeadOf(tab: Tab): TabHead {
  const five = useFiveTabs();
  const { other } = useNavShell();
  return useMemo(() => {
    if (!five) return { titles: null, listed: false };
    if (listedOn(five, tab)) return { titles: null, listed: true };
    const pages = pagesOf(markedTab(five, tab).pages, other);
    const titles = pages.map((page) => ({
      label: pageOfTab(page).label,
      open: page === tab,
      onPress: () => openTabPage(page),
    }));
    return { titles: titles.length > 1 ? titles : null, listed: false };
  }, [five, other, tab]);
}
