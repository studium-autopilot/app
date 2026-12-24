import { isOtherProgramme } from "@studium-autopilot/core";
import { useRootNavigationState } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { desktopScreens } from "../../native/desktopPlatform";
import { BAR_TRIAL, BAR_VERSION, markedTab, pagesOf, tapped, type BarTab } from "../../runtime/bars";
import { openModule, openSearch, openTabPage, putOverList, useNamedPages } from "../../runtime/navigation";
import { PAGES, SETTINGS_PAGE, type Tab } from "../../runtime/pages";
import { pageShortcut } from "../../runtime/pageKeys";
import { atOwnPage, openPlace, openStack, type NavState } from "../../runtime/tabs";
import { listenKeys } from "../../runtime/usePageKeys";
import { useActions, useSnapshotSelector } from "../../state/store";
import { FLOAT_HEIGHT, SPACE, type PageFrame } from "../../ui";
import { barClear, barScale, isFive, mayChoose, NARROW_WIDTH, navForm, WIDE_WIDTH } from "./navForm";
import type { NavShell } from "./navShell";

/**
 * How the way around the app stands in this window (`navForm`), what is open, and what its entries do. Only the drawing follows
 * the window: the open pages and their history stay.
 */
export function usePagesNav() {
  const window = useWindowDimensions();
  const { width, fontScale } = window;
  const { top, right, bottom, left } = useSafeAreaInsets();
  const other = useSnapshotSelector((s) => isOtherProgramme(s.study.profile));
  const choice = useSnapshotSelector((s) => s.settings.sidebar);
  const tried = useSnapshotSelector((s) => s.settings.barVersion);
  const actions = useActions();
  const version = BAR_TRIAL ? (tried ?? BAR_VERSION) : BAR_VERSION;
  const form = navForm(window, choice);
  const five = isFive(form);
  useNamedPages(five ? version : null);
  const scale = barScale(width, fontScale);
  const side = form === "bar" ? 0 : form === "wide" ? WIDE_WIDTH : NARROW_WIDTH + left;

  // A mouse can't pull a page to refresh: the Windows app's button stands over the bar, and a page's last row over both.
  const button = form === "bar" && desktopScreens() ? FLOAT_HEIGHT + SPACE.s : 0;
  const frame = useMemo<PageFrame>(
    () => ({
      width: width - side - (form === "tabs" ? right : 0),
      insets:
        form === "bar" ? { top, right, bottom, left } : { top, right: form === "tabs" ? 0 : right, bottom, left: 0 },
      clear: form === "bar" ? barClear(bottom, scale) + button : 0,
      window: { top, right, bottom, left },
    }),
    [form, width, side, scale, button, top, right, bottom, left],
  );

  const root = useRootNavigationState() as NavState | undefined;
  const place = openPlace(root);
  // Only when another tab opened, never when the window changed: moved, a page is drawn anew and loses its place.
  const stack = openStack(root);
  useEffect(putOverList, [stack]);
  const [tops, setTops] = useState<NavShell["tops"]>({});
  /** The open tab once more: back to its own page; there, to the top. */
  const again = () => {
    const { tab } = place;
    if (atOwnPage(root)) setTops((was) => ({ ...was, [tab]: (was[tab] ?? 0) + 1 }));
    else openTabPage(tab, true);
  };
  // The page of each of the bar's tabs used last: Lernen opens on Karteikarten again.
  const last = useRef<Partial<Record<BarTab["key"], Tab>>>({});
  const marked = markedTab(version, place.tab);
  useEffect(() => {
    last.current[marked.key] = place.tab;
  }, [marked.key, place.tab]);
  const onBar = (bar: BarTab) => {
    const next = tapped({ version, bar, open: place.tab, last: last.current[bar.key], other });
    if (next) openTabPage(next.tab, next.atStart);
    else again();
  };
  const onPage = (tab: Tab) => {
    if (tab !== place.page) openTabPage(tab);
    else if (tab === place.tab) again();
    // Marked over Einstellungen, where Mehr opened it: at its start in its own tab, not Einstellungen.
    else openTabPage(tab, true);
  };

  const shell = useMemo<NavShell>(() => ({ form, version, other, tops }), [form, version, other, tops]);
  const pages = pagesOf(
    PAGES.map((page) => page.tab),
    other,
  );
  const onSide = mayChoose(window) ? () => void actions.settings.setSidebar(form === "wide" ? "narrow" : "wide") : null;
  return {
    form,
    side,
    scale,
    frame,
    shell,
    place,
    marked,
    pages,
    onBar,
    onPage,
    onModule: openModule,
    onSearch: openSearch,
    onSide,
  };
}

export type PagesNav = ReturnType<typeof usePagesNav>;

/** The Windows app's page shortcuts (`pageShortcut`), off while a sheet or the flashcard session lies over the pages. */
export function usePageShortcuts({ pages, onPage, onSearch, onSide }: PagesNav, active: boolean): void {
  const now = useRef({ pages, onPage, onSearch, onSide });
  useEffect(() => {
    now.current = { pages, onPage, onSearch, onSide };
  });
  useEffect(() => {
    if (!active) return undefined;
    return listenKeys((press, focus) => {
      const shortcut = pageShortcut(press, focus);
      const open = now.current;
      if (shortcut?.kind === "search") open.onSearch();
      else if (shortcut?.kind === "sidebar" && open.onSide) open.onSide();
      else if (shortcut?.kind === "page") {
        const tab = [...open.pages, SETTINGS_PAGE.tab][shortcut.index];
        if (tab === undefined) return false;
        open.onPage(tab);
      } else return false;
      return true;
    });
  }, [active]);
}
