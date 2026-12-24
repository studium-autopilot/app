/**
 * The tabs as data (`app/(seiten)/_layout.tsx`): which one is open, and what they are after a move the router's own calls can't
 * say, one tab's stack set to exactly its own page, or that page and one over it. Pushed instead, a second Studium piled up under
 * every module the menu opened. Pure, so the moves are tested in Node; `navigation.tsx` dispatches them.
 */
import { EVERY_PAGE, tabRoute, type Tab } from "./pages";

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
  return { tab, module, search: page?.name === "studium/suche" };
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

/** The tabs with `tab` open at its own page, or at `over` right above it. What stays keeps its key, and so its scroll position. */
export function withTabAt<S extends NavState>(tabs: S, tab: Tab, over?: StackPage): S {
  return moved(tabs, tab, (route) => {
    const own = EVERY_PAGE.find((page) => page.tab === tab)?.route ?? "index";
    const stack = route.state;
    const first = stack?.routes[0]?.name === own ? stack.routes[0] : { name: own };
    const second = stack?.routes[1];
    const above = !over ? [] : [second && samePage(second, over) ? second : over];
    return { ...route, state: { ...stack, index: above.length, routes: [first, ...above] } };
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
