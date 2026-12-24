/**
 * The tabs as data (`app/(seiten)/_layout.tsx`): which one is open, and what they are after a move the router's own calls can't
 * say, one tab's stack set to exactly its own page, or that page and one over it. Pushed instead, a second Studium piled up under
 * every module the menu opened. Pure, so the moves are tested in Node; `navigation.tsx` dispatches them.
 */
import { EVERY_PAGE, pageOfTab, tabRoute, type Tab } from "./pages";

/** A navigator's state as far as a move reads it. */
export interface NavState {
  key?: string;
  index?: number;
  routes: readonly NavRoute[];
}
interface NavRoute {
  name: string;
  key?: string;
  params?: object;
  state?: NavState;
}

/** A page over a tab's own one, by its route in the tab's stack (`studium/[code]`). */
export interface StackPage {
  name: string;
  params: Readonly<Record<string, string>>;
}

/**
 * The tabs the student sees, or null before they are there. A link over an open sheet brings tabs of its own above it
 * (`startLink.ts`), so the last ones count.
 */
export function openTabs(root: NavState | undefined): NavState | null {
  for (const route of [...(root?.routes ?? [])].reverse()) {
    const found = route.name === "(seiten)" ? (route.state ?? null) : openTabs(route.state);
    if (found) return found;
  }
  return null;
}

/** The tab that is open. */
export function openTab(tabs: NavState): Tab | null {
  const name = tabs.routes[tabs.index ?? 0]?.name;
  return EVERY_PAGE.find((page) => tabRoute(page.tab) === name)?.tab ?? null;
}

/** Where the student is, as the bar and the sidebar mark it: the open tab, and in Studium the module or the search over it. */
export interface OpenPlace {
  tab: Tab;
  /** The page a sidebar marks: the tab's own, or one opened from the five tabs' list before the window grew (`listedAt`). */
  page: Tab;
  module: string | null;
  search: boolean;
}

export function openPlace(root: NavState | undefined): OpenPlace {
  const tabs = openTabs(root);
  const tab = (tabs && openTab(tabs)) ?? "heute";
  const stack = tabs?.routes[tabs.index ?? 0]?.state;
  const page = tab === "studium" ? stack?.routes[stack.index ?? stack.routes.length - 1] : undefined;
  const code = (page?.params as { code?: unknown } | undefined)?.code;
  // A module's own page and its Modulinfo.
  const module = /^studium\/(?:info\/)?\[code\]$/.test(page?.name ?? "") && typeof code === "string" ? code : null;
  const listed = (stack?.routes ?? []).slice(listedAt(stack?.routes ?? [])).reverse();
  const shown = listed.map(({ name }) => ownPage(name)).find((own) => own !== undefined);
  return { tab, page: shown ?? tab, module, search: page?.name === "studium/suche" };
}

/** The key of the open tab's stack, once it is drawn. */
export function openStack(root: NavState | undefined): string | undefined {
  const tabs = openTabs(root);
  return tabs?.routes[tabs.index ?? 0]?.state?.key;
}

/** The tab whose own page a route is. */
const ownPage = (route: string | undefined): Tab | undefined => EVERY_PAGE.find((page) => page.route === route)?.tab;

/**
 * Where in a tab's stack the pages begin that only the five tabs' list leads to: Mensa over Einstellungen, in C Einstellungen
 * over Heute. The stack's length without any.
 */
function listedAt(stack: readonly NavRoute[]): number {
  const settings = (i: number) => ownPage(stack[i]?.name) === "einstellungen";
  const at = stack.findIndex((page, i) => i > 0 && ownPage(page.name) && (settings(i) || settings(i - 1)));
  return at === -1 ? stack.length : at;
}

/** Whether nothing lies over the pages (a sheet), and the open tab shows its own page: the router then has no page to go back to. */
export function atOwnPage(root: NavState | undefined): boolean {
  const top = root?.routes[root.index ?? root.routes.length - 1];
  if (!top) return false;
  if (top.name !== "(seiten)") return atOwnPage(top.state);
  return (top.state?.routes[top.state.index ?? 0]?.state?.index ?? 0) === 0;
}

/** The tabs with `tab` open where the student left it. */
export function withTab<S extends NavState>(tabs: S, tab: Tab): S {
  return moved(tabs, tab, (route) => route);
}

/** The same beside a sidebar, which names every page itself: without the pages the five tabs' list led to. */
export function withTabUnlisted<S extends NavState>(tabs: S, tab: Tab): S {
  return moved(tabs, tab, (route) => {
    const stack = route.state;
    const at = listedAt(stack?.routes ?? []);
    return !stack || at === stack.routes.length
      ? route
      : { ...route, state: { ...stack, index: at - 1, routes: stack.routes.slice(0, at) } };
  });
}

/**
 * The tabs with the open tab's pages over those of `lists`, the first of which is a tab's own: a page that a link opened alone in
 * its tab gets its list under it, as if it was opened there. The tab it stood in starts anew.
 */
export function withPagesOver<S extends NavState>(tabs: S, lists: readonly [Tab, ...Tab[]]): S {
  const open = tabs.index ?? 0;
  const [first, ...rest] = lists;
  // Without their keys: the other tab's stack draws them anew.
  const pages = [
    ...rest.map((tab) => ({ name: pageOfTab(tab).route })),
    ...(tabs.routes[open]?.state?.routes ?? []).map(({ name, params }) => (params ? { name, params } : { name })),
  ];
  const routes = tabs.routes.map((route, i) => (i === open ? { name: route.name } : route));
  return moved({ ...tabs, routes }, first, (route) => ({
    ...route,
    state: { ...route.state, index: pages.length, routes: [bottom(route, first), ...pages] },
  }));
}

/** A tab's own page as it lies at the bottom of its stack, the one that is there already if it is. */
function bottom(route: NavRoute, tab: Tab): NavRoute {
  const own = pageOfTab(tab).route;
  const first = route.state?.routes[0];
  return first?.name === own ? first : { name: own };
}

/** The tabs with `tab` open at its own page, or at `over` right above it. What stays keeps its key, and so its scroll position. */
export function withTabAt<S extends NavState>(tabs: S, tab: Tab, over?: StackPage): S {
  return moved(tabs, tab, (route) => {
    const stack = route.state;
    const second = stack?.routes[1];
    const above = !over ? [] : [second && samePage(second, over) ? second : over];
    return { ...route, state: { ...stack, index: above.length, routes: [bottom(route, tab), ...above] } };
  });
}

/** The tabs without the pages `keys` and what was opened from them, in whichever tab they stand; a tab's own page stays. */
export function withoutPages<S extends NavState>(tabs: S, keys: ReadonlySet<string>): S {
  const routes = tabs.routes.map((route) => {
    const stack = route.state;
    const at = stack?.routes.findIndex((page, i) => i > 0 && page.key !== undefined && keys.has(page.key)) ?? -1;
    return !stack || at < 1
      ? route
      : { ...route, state: { ...stack, index: at - 1, routes: stack.routes.slice(0, at) } };
  });
  return { ...tabs, routes };
}

function moved<S extends NavState>(tabs: S, tab: Tab, change: (route: NavRoute) => NavRoute): S {
  const name = tabRoute(tab);
  const at = tabs.routes.findIndex((route) => route.name === name);
  const index = at === -1 ? tabs.routes.length : at;
  const routes = [...tabs.routes];
  routes[index] = change(tabs.routes[index] ?? { name });
  // The history is the router's to work out again: Android's back goes from the new tab to Heute.
  return { ...tabs, index, routes, history: undefined };
}

function samePage(route: NavRoute, page: StackPage): boolean {
  const params = (route.params ?? {}) as Record<string, unknown>;
  return route.name === page.name && Object.entries(page.params).every(([key, value]) => params[key] === value);
}
