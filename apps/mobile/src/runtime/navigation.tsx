import { router, useNavigationContainerRef, type Href } from "expo-router";
import { useEffect } from "react";
import { EVERY_PAGE, HOME, inOwnTab, inTab, type Tab } from "./pages";
import { openTab, openTabs, withoutPages, withTab, withTabAt, type NavState } from "./tabs";

/** The app's navigation, whose tabs the router's own calls can't set to a page exactly (`tabs.ts`). */
type Container = Pick<ReturnType<typeof useNavigationContainerRef>, "getRootState" | "dispatch">;
let container: Container | null = null;

/** The root layout hands it over once. */
export function useTabMoves(): void {
  const ref = useNavigationContainerRef();
  useEffect(() => {
    container = ref;
    return () => void (container = null);
  }, [ref]);
}

/** Moves the tabs in one step, so no page shows in between; false while there are none (a sheet the app started with). */
function move(change: (tabs: NavState) => NavState): boolean {
  const tabs = openTabs(container?.getRootState() as NavState | undefined);
  if (!container || !tabs?.key) return false;
  // The router takes a complete state only, and drops any other without an error in a release build.
  container.dispatch({ type: "RESET", payload: change(tabs), target: tabs.key });
  return true;
}

const tabOf = (href: string): Tab | undefined => EVERY_PAGE.find((page) => page.href === href)?.tab;

/** Opens a page in its own tab at its start: a tile on Heute that names a whole page (ECTS: Studium). */
export function openPage(href: string): void {
  const tab = tabOf(href);
  if (!tab || !move((tabs) => withTabAt(tabs, tab))) router.push(inOwnTab(href) as Href);
}

/** A module in Studium's tab, over Studium and nothing else, so back leads there and not to the module before. */
export function openModule(code: string): void {
  const opened = move((tabs) => withTabAt(tabs, "studium", { name: "studium/[code]", params: { code } }));
  if (!opened) router.push({ pathname: "/studium/[code]", params: { code } });
}

/** ≡'s pages: another tab opens where the student left it, the open one goes back to its own page. */
export function openFromMenu(href: string): void {
  const tab = tabOf(href);
  const opened = tab && move((tabs) => (openTab(tabs) === tab ? withTabAt(tabs, tab) : withTab(tabs, tab)));
  if (!opened) router.push(inOwnTab(href) as Href);
}

const gone = { keys: new Set<string>(), inView: false };

/**
 * Takes a page that can't be shown any more off its tab, so the tab isn't left at it; the one in view leads to Heute. Pages that
 * go together (a module and its info, in two tabs) go in one move: each move starts from the tabs as last drawn, so the second
 * of two brought back what the first took off.
 */
export function leavePage(key: string, inView: boolean): void {
  if (!gone.keys.size) queueMicrotask(leaveTogether);
  gone.keys.add(key);
  gone.inView ||= inView;
}

function leaveTogether(): void {
  const { inView } = gone;
  const keys = new Set(gone.keys);
  gone.keys.clear();
  gone.inView = false;
  move((tabs) => {
    const left = withoutPages(tabs, keys);
    return inView ? withTabAt(left, "heute") : left;
  });
}

/**
 * Opens a page from a link inside another page (Prüfungen's "Prüfungsamt und Hörsäle" to Kontakte & Orte): over it, in the open
 * tab, so back returns to the page the link is on.
 */
export function openPageLink(href: string): void {
  router.push(href as Href);
}

/**
 * A link's address over the page the student is on: with a sheet over the pages the router can't tell which tab is open, and
 * opened the link in Heute's.
 */
export function overOpenPage(route: string): string {
  const tabs = openTabs(container?.getRootState() as NavState | undefined);
  const tab = tabs && openTab(tabs);
  return tab ? inTab(tab, route) : route;
}

/**
 * Back, or where a screen opened without a history (a link from outside, a restored window, the Windows app's reload) belongs:
 * `router.back()` with nothing to go back to did nothing, and the student sat on a sheet with no way out.
 */
export function goBack(fallback: string = HOME): void {
  if (router.canGoBack()) router.back();
  else router.replace(inOwnTab(fallback) as Href, { withAnchor: true });
}
