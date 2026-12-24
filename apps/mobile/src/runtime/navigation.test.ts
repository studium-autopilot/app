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

const { goBack, leavePage, openFromMenu, openModule, openPage, openPageLink, useTabMoves } =
  await import("./navigation");
/** The root layout, as far as it hands its container over. */
function Layout() {
  useTabMoves();
  return null;
}
Layout();

beforeEach(() => {
  calls.length = 0;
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
    openFromMenu("/termine");
    openModule("B180");
    expect(calls).toEqual([
      "push /(heute)",
      "push /(termine)/termine",
      'push {"pathname":"/studium/[code]","params":{"code":"B180"}}',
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
