import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
const router = vi.hoisted(() => ({
  push: (_href: unknown) => {},
  canGoBack: (): boolean => true,
  back: () => {},
  replace: (_href: string, _options?: object) => {},
}));
const container = vi.hoisted(() => ({ getRootState: (): unknown => undefined, dispatch: (_action: unknown) => {} }));
vi.mock("expo-router", () => ({ router, useNavigationContainerRef: () => container }));
vi.mock("react", () => ({ useEffect: (run: () => void) => run() }));

const {
  backToList,
  goBack,
  leavePage,
  openBesideOrOver,
  openModule,
  openPage,
  openPageLink,
  openSearch,
  openTabPage,
  putOverList,
  stepBack,
  useNamedPages,
  useTabMoves,
} = await import("./navigation");
/** The root layout, as far as it hands its container over. */
function Layout() {
  useTabMoves();
  return null;
}
Layout();
/** The pages' layout, as far as it says which pages the bar names; null beside a sidebar. */
function Bar({ version }: { version: Parameters<typeof useNamedPages>[0] }) {
  useNamedPages(version);
  return null;
}

/** The tabs as drawn: each with its own page and what lies over it, `open` in view, under `sheet` if one is up. */
function tabs(open: string, over: Record<string, string[]> = {}, sheet = false) {
  const names = ["heute", "termine", "pruefungen", "studium", "lernplan", "karteikarten", "mensa", "einstellungen"];
  const routes = names.map((name) => {
    const pages = [{ name: name === "heute" ? "index" : name }, ...(over[name] ?? []).map((page) => ({ name: page }))];
    return { name: `(${name})`, state: { index: pages.length - 1, routes: pages } };
  });
  const seiten = { name: "(seiten)", state: { key: "tabs", index: names.indexOf(open), routes } };
  container.getRootState = () => ({
    index: sheet ? 1 : 0,
    routes: [seiten, ...(sheet ? [{ name: "termin-neu" }] : [])],
  });
  container.dispatch = (action) => {
    const { payload } = action as { payload: { index: number; routes: typeof routes } };
    const at = payload.routes[payload.index];
    calls.push(`${at?.name} ${at?.state.routes.map((page) => page.name).join(" > ")}`);
  };
}

beforeEach(() => {
  calls.length = 0;
  Bar({ version: null });
  container.getRootState = () => undefined;
  router.push = (href) => void calls.push(`push ${typeof href === "string" ? href : JSON.stringify(href)}`);
  router.canGoBack = () => true;
  router.back = () => void calls.push("back");
  router.replace = (href, options) => void calls.push(`replace ${href} ${JSON.stringify(options)}`);
});

describe("navigation", () => {
  it("goes to the page's own tab when there is no history, a detail over its page", () => {
    goBack("/karteikarten");
    router.canGoBack = () => false;
    goBack("/einstellungen/daten");
    goBack();
    expect(calls).toEqual([
      "back",
      'replace /(einstellungen)/einstellungen/daten {"withAnchor":true}',
      'replace /(heute) {"withAnchor":true}',
    ]);
  });

  it("opens a link in a page's content over that page, in the open tab", () => {
    openPageLink("/kontakte");
    expect(calls).toEqual(["push /kontakte"]);
  });

  it("still opens the page where there are no tabs to move", () => {
    openPage("/");
    openTabPage("termine");
    openModule("B180");
    expect(calls).toEqual([
      "push /(heute)",
      "push /(termine)/termine",
      'push {"pathname":"/studium/[code]","params":{"code":"B180"}}',
    ]);
  });

  it("opens a tile's page in its own tab where the bar names it, else over Heute", () => {
    tabs("heute", { studium: ["studium/[code]"] });
    Bar({ version: "a" });
    openPage("/studium");
    openPage("/lernplan");
    Bar({ version: "b" });
    openPage("/lernplan");
    Bar({ version: null });
    openPage("/lernplan");
    expect(calls).toEqual([
      "(studium) studium/index",
      "(lernplan) lernplan/index",
      "push /lernplan",
      "(lernplan) lernplan/index",
    ]);
  });

  it("goes back from a page the bar doesn't name to its list, before the router would leave for Heute", () => {
    tabs("mensa");
    Bar({ version: "a" });
    expect([stepBack(), backToList()]).toEqual([true, true]);
    goBack();
    expect(calls).toEqual(Array(3).fill("(einstellungen) einstellungen/index"));
  });

  it("lays a listed page that a link opened alone over its list, and leaves every other tab as it is", () => {
    tabs("mensa", { mensa: ["studium/[code]"] });
    for (const version of ["a", "c", null] as const) {
      Bar({ version });
      putOverList();
    }
    tabs("termine");
    Bar({ version: "a" });
    putOverList();
    expect(calls).toEqual([
      "(einstellungen) einstellungen/index > mensa > studium/[code]",
      "(heute) index > einstellungen/index > mensa > studium/[code]",
    ]);
  });

  it("leaves the way back to the router from a page over a listed one, under a sheet, and beside a sidebar", () => {
    Bar({ version: "a" });
    tabs("mensa", { mensa: ["studium/[code]"] });
    stepBack();
    tabs("mensa", {}, true);
    stepBack();
    Bar({ version: null });
    tabs("mensa");
    stepBack();
    expect(calls).toEqual(["back", "back", "back"]);
    router.canGoBack = () => false;
    expect(stepBack()).toBe(false);
  });

  it("turns to the other page of a shared tab, and opens it over the page elsewhere", () => {
    tabs("lernplan");
    Bar({ version: "a" });
    openBesideOrOver("/karteikarten");
    Bar({ version: null });
    openBesideOrOver("/karteikarten");
    expect(calls).toEqual(["(karteikarten) karteikarten", "push /karteikarten"]);
  });

  it("opens the search and a listed page over nothing but their own page", () => {
    tabs("heute", { studium: ["studium/[code]", "studium/info/[code]"], mensa: ["studium/[code]"] });
    openSearch();
    openTabPage("mensa");
    openTabPage("mensa", true);
    expect(calls).toEqual([
      "(studium) studium/index > studium/suche",
      "(mensa) mensa > studium/[code]",
      "(mensa) mensa",
    ]);
  });

  it("takes the pages that go together off their tabs in one move, and leads to Heute from the one in view", async () => {
    const page = (key: string) => ({ name: "studium/[code]", key });
    const tab = (name: string, own: string, ...over: string[]) => ({
      name: `(${name})`,
      state: { index: over.length, routes: [{ name: own, key: name }, ...over.map(page)] },
    });
    const routes = [
      tab("heute", "index"),
      tab("termine", "termine/index", "a"),
      tab("studium", "studium/index", "b", "c"),
    ];
    const moves: { payload: { index: number; routes: { state: { routes: { key: string }[] } }[] } }[] = [];
    // As the router does within one commit: every read gives the tabs as last drawn, whatever was dispatched since.
    container.getRootState = () => ({ routes: [{ name: "(seiten)", state: { key: "tabs", index: 1, routes } }] });
    container.dispatch = (action) => void moves.push(action as (typeof moves)[number]);
    leavePage("a", false);
    leavePage("b", false);
    leavePage("c", false);
    leavePage("a", true);
    await Promise.resolve();
    expect(moves).toHaveLength(1);
    expect(moves[0]?.payload.index).toBe(0);
    expect(moves[0]?.payload.routes.map((route) => route.state.routes.map(({ key }) => key))).toEqual([
      ["heute"],
      ["termine"],
      ["studium"],
    ]);
  });
});
