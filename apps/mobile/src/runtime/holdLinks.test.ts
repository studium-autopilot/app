import { expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const went: unknown[] = [];
  const go = (to: unknown) => void went.push(to);
  const tabs = {
    key: "tabs",
    index: 0,
    routes: [
      { key: "h", name: "(heute)" },
      { key: "l", name: "(lernplan)" },
    ],
  };
  return {
    went,
    router: { push: go, navigate: go, replace: go, back: () => go("back"), canGoBack: () => true },
    container: {
      getRootState: () => ({ key: "root", index: 0, routes: [{ key: "s", name: "(seiten)", state: tabs }] }),
      dispatch: (action: { type: string }) => go(action.type),
    },
  };
});
vi.mock("react", () => ({ useEffect: (run: () => void) => run() }));
vi.mock("expo-router", () => ({ router: mocks.router, useNavigationContainerRef: () => mocks.container }));

import { goBack, holdLinks, openPage, openPageLink, useTabMoves } from "./navigation";

const { went, router } = mocks;
const links = () => {
  openPage("/lernplan");
  openPageLink("/studium/suche");
  router.push("/sitzung");
  router.navigate("/sitzung");
  router.replace("/sitzung");
};

/** The root layout, as far as it hands its container over. */
function Layout() {
  useTabMoves();
  return null;
}

it("a page with invented data leads nowhere but back, in the tabs neither, and the links go again once it closes", () => {
  Layout();
  const letGo = holdLinks();
  links();
  expect(went).toEqual([]);
  goBack();
  expect(went).toEqual(["back"]);
  letGo();
  went.length = 0;
  links();
  // The page moves in the tabs themselves.
  expect(went).toContain("RESET");
  expect(went.filter((to) => to === "/sitzung")).toHaveLength(3);
});
