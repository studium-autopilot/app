import { router, useNavigationContainerRef, type Href } from "expo-router";
import { useEffect } from "react";
import { listedOn, markedTab, type BarVersion } from "./bars";
import { EVERY_PAGE, HOME, inOwnTab, inTab, pageOfTab, type Tab } from "./pages";
import {
  atOwnPage,
  openTab,
  openTabs,
  withoutPages,
  withPagesOver,
  withTab,
  withTabAt,
  withTabUnlisted,
  type NavState,
} from "./tabs";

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

const rootState = () => container?.getRootState() as NavState | undefined;

/** The version whose five tabs show, or null beside a sidebar, which names every page. */
let five: BarVersion | null = null;

/** The pages' layout says which pages its bar names. */
export function useNamedPages(version: BarVersion | null): void {
  useEffect(() => {
    five = version;
    return () => void (five = null);
  }, [version]);
}

/**
 * Only on the branch trial/heute: while a page shows invented data ("Beispieltage (Test)"), its links lead nowhere, since the
 * pages behind them show the student's own. Returns what lets them go again; back (`goBack`) works all the while.
 */
export function holdLinks(): () => void {
  const { push, navigate, replace } = router;
  const was = container;
  const nowhere = () => undefined;
  Object.assign(router, { push: nowhere, navigate: nowhere, replace: nowhere });
  container = null;
  return () => {
    Object.assign(router, { push, navigate, replace });
    container = was;
  };
}

/** Moves the tabs in one step, so no page shows in between; false while there are none (a sheet the app started with). */
function move(change: (tabs: NavState) => NavState): boolean {
  const tabs = openTabs(rootState());
  if (!container || !tabs?.key) return false;
  // The router takes a complete state only, and drops any other without an error in a release build.
  container.dispatch({ type: "RESET", payload: change(tabs), target: tabs.key });
  return true;
}

const tabOf = (href: string): Tab | undefined => EVERY_PAGE.find((page) => page.href === href)?.tab;

/**
 * Opens a page in its own tab at its start: a tile on Heute that names a whole page (ECTS: Studium). A page the bar doesn't name
 * (Lernplan where it is in Mehr) opens over the one the tile is on, or no mark would say where the student is.
 */
export function openPage(href: string): void {
  const tab = tabOf(href);
  if (tab && five && listedOn(five, tab)) router.push(href as Href);
  else if (!tab || !move((tabs) => withTabAt(tabs, tab))) router.push(inOwnTab(href) as Href);
}

/** A module in Studium's tab, over Studium and nothing else, so back leads there and not to the module before. */
export function openModule(code: string): void {
  const opened = move((tabs) => withTabAt(tabs, "studium", { name: "studium/[code]", params: { code } }));
  if (!opened) router.push({ pathname: "/studium/[code]", params: { code } });
}

/** The app's search, over Studium as Studium's own magnifier opens it. */
export function openSearch(): void {
  if (!move((tabs) => withTabAt(tabs, "studium", { name: "studium/suche", params: {} }))) router.push("/studium/suche");
}

/** A page from the bar or the sidebar, where the student left it; `atStart` at its own page. */
export function openTabPage(tab: Tab, atStart = false): void {
  const left = five ? withTab : withTabUnlisted;
  const opened = move((tabs) => (atStart ? withTabAt(tabs, tab) : left(tabs, tab)));
  if (!opened) router.push(inOwnTab(pageOfTab(tab).href) as Href);
}

/** A link to a page that shares the open tab of the bar (Lernplan's cards) turns to it, as its title does; elsewhere over the open page. */
export function openBesideOrOver(href: string): void {
  const tab = tabOf(href);
  const tabs = openTabs(rootState());
  const open = tabs && openTab(tabs);
  if (tab && open && five && markedTab(five, open).pages.includes(tab)) openTabPage(tab);
  else router.push(href as Href);
}

/**
 * A page the bar doesn't name that a link opened in its own tab, laid over its list: from there the iPhone's swipe leads back as
 * from every page with ‹, which it can't across two tabs.
 */
export function putOverList(): void {
  const tabs = openTabs(rootState());
  const open = tabs && openTab(tabs);
  if (!five || !open) return;
  const lists: Tab[] = [];
  for (let list = listedOn(five, open); list; list = listedOn(five, list)) lists.unshift(list);
  const [first, ...rest] = lists;
  if (first) move((all) => withPagesOver(all, [first, ...rest]));
}

/** Only on the branch trial/tabs: Einstellungen where `version` has it, and no tab left at a page another version listed. */
export function openSettingsIn(version: BarVersion): void {
  if (!five) return;
  move((tabs) => {
    const clean = EVERY_PAGE.reduce((all, { tab }) => withTabUnlisted(all, tab), tabs);
    return listedOn(version, "einstellungen")
      ? withTabAt(clean, "heute", { name: "einstellungen/index", params: {} })
      : withTabAt(clean, "einstellungen");
  });
}

/**
 * From a page the bar doesn't name to the one that lists it, where it stands in its own tab because a sidebar opened it before the
 * window shrank; false where the router has the way back.
 */
export function backToList(): boolean {
  const root = rootState();
  const tabs = five && atOwnPage(root) ? openTabs(root) : null;
  const open = tabs && openTab(tabs);
  const list = five && open ? listedOn(five, open) : null;
  return list !== null && move((all) => withTabAt(all, list));
}

/** One step back, as ‹ does it; false where there is nothing before the page. */
export function stepBack(): boolean {
  if (backToList()) return true;
  if (!router.canGoBack()) return false;
  router.back();
  return true;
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
  const tabs = openTabs(rootState());
  const tab = tabs && openTab(tabs);
  return tab ? inTab(tab, route) : route;
}

/**
 * Back, or where a screen opened without a history (a link from outside, a restored window, the Windows app's reload) belongs:
 * `router.back()` with nothing to go back to did nothing, and the student sat on a sheet with no way out.
 */
export function goBack(fallback: string = HOME): void {
  if (!stepBack()) router.replace(inOwnTab(fallback) as Href, { withAnchor: true });
}
