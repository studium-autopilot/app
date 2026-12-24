import { describe, expect, it } from "vitest";
import { atOwnPage, openPlace, openTab, openTabs, withoutPages, withTab, withTabAt, type NavState } from "./tabs";

/** The tabs as the router keeps them: Heute with a module over it, Studium left at a module, the others never opened. */
const tabs = {
  key: "tabs",
  index: 0,
  routes: [
    {
      name: "(heute)",
      key: "h",
      state: {
        key: "hs",
        index: 1,
        routes: [
          { name: "index", key: "h0" },
          { name: "studium/[code]", key: "h1" },
        ],
      },
    },
    {
      name: "(studium)",
      key: "s",
      state: {
        key: "ss",
        index: 2,
        routes: [
          { name: "studium/index", key: "s0" },
          { name: "studium/[code]", key: "s1", params: { code: "B180" } },
          { name: "studium/info/[code]", key: "s2", params: { code: "B180" } },
        ],
      },
    },
  ],
} satisfies NavState;
const stack = (state: NavState, name: string) => state.routes.find((route) => route.name === name)?.state;
const B210 = { name: "studium/[code]", params: { code: "B210" } };

describe("withTab", () => {
  it("opens another tab where the student left it", () => {
    const next = withTab(tabs, "studium");
    expect(openTab(next)).toBe("studium");
    expect(stack(next, "(studium)")).toBe(tabs.routes[1]?.state);
    expect(stack(next, "(heute)")).toBe(tabs.routes[0]?.state);
  });

  it("opens one that never was, which the router then fills with its own page", () => {
    const next = withTab(tabs, "mensa");
    expect(openTab(next)).toBe("mensa");
    expect(next.routes.at(-1)).toEqual({ name: "(mensa)" });
  });
});

describe("withTabAt", () => {
  it("goes back to the tab's own page, the same one, so it keeps its scroll position", () => {
    expect(stack(withTabAt(tabs, "studium"), "(studium)")).toMatchObject({ index: 0, routes: [{ key: "s0" }] });
  });

  it("puts a module right over Studium, never over the module or the Studium before", () => {
    const next = withTabAt(withTabAt(tabs, "studium", B210), "studium", B210);
    const { index, routes } = stack(next, "(studium)") ?? { index: -1, routes: [] };
    expect(index).toBe(1);
    expect(routes.map((route) => route.name)).toEqual(["studium/index", "studium/[code]"]);
    expect(routes[1]).toMatchObject({ params: { code: "B210" } });
  });

  it("keeps the module's page that is open already", () => {
    const next = withTabAt(tabs, "studium", { ...B210, params: { code: "B180" } });
    expect(stack(next, "(studium)")?.routes[1]?.key).toBe("s1");
  });

  it("opens a module over Studium in a tab that never was open", () => {
    const next = withTabAt({ ...tabs, routes: tabs.routes.slice(0, 1) }, "studium", B210);
    expect(stack(next, "(studium)")).toEqual({ index: 1, routes: [{ name: "studium/index" }, B210] });
  });
});

describe("withoutPages", () => {
  it("takes pages and what was opened from them off every tab, which then opens at its own page", () => {
    const next = withoutPages(tabs, new Set(["s1", "s2", "h1"]));
    expect(openTab(next)).toBe("heute");
    expect(stack(next, "(studium)")).toEqual({ key: "ss", index: 0, routes: [{ name: "studium/index", key: "s0" }] });
    expect(stack(next, "(heute)")?.routes).toEqual([{ name: "index", key: "h0" }]);
  });

  it("leaves a tab's own page and every other page as they are", () => {
    expect(withoutPages(tabs, new Set(["s0"]))).toEqual(tabs);
    expect(stack(withoutPages(tabs, new Set(["s2"])), "(studium)")?.routes.map((page) => page.key)).toEqual([
      "s0",
      "s1",
    ]);
  });
});

describe("openTabs", () => {
  const root = (...routes: NavState["routes"]): NavState => ({ routes: [{ name: "__root", state: { routes } }] });

  it("finds the tabs under a sheet, and the ones a link brought above it", () => {
    const pages = { name: "(seiten)", state: tabs };
    const above = { ...tabs, key: "above" };
    expect(openTabs(root(pages, { name: "mail-neu" }))?.key).toBe("tabs");
    expect(openTabs(root(pages, { name: "mail-neu" }, { name: "(seiten)", state: above }))?.key).toBe("above");
  });

  it("finds none in the first start or before the navigation is there", () => {
    expect(openTabs(root({ name: "einrichtung" }))).toBeNull();
    expect(openTabs(undefined)).toBeNull();
  });
});

describe("openPlace", () => {
  const root = (open: number, over?: string) => ({
    index: over ? 1 : 0,
    routes: [{ name: "(seiten)", state: { ...tabs, index: open } }, ...(over ? [{ name: over }] : [])],
  });

  it("marks the open tab, and the module only in Studium, also on its info and under a sheet", () => {
    expect(openPlace(root(0))).toEqual({ tab: "heute", module: null, search: false });
    expect(openPlace(root(1))).toEqual({ tab: "studium", module: "B180", search: false });
    expect(openPlace(root(1, "mail-neu"))).toEqual({ tab: "studium", module: "B180", search: false });
    expect(openPlace(undefined)).toEqual({ tab: "heute", module: null, search: false });
  });

  it("marks the search in Studium, not Studium's plan", () => {
    const study = (name: string) =>
      openPlace({
        routes: [{ name: "(seiten)", state: { ...tabs, ...withTabAt(tabs, "studium", { name, params: {} }) } }],
      });
    expect(study("studium/suche")).toEqual({ tab: "studium", module: null, search: true });
    expect(study("studium/musterplan")).toEqual({ tab: "studium", module: null, search: false });
  });

  it("knows a tab's own page from one over it and from a sheet", () => {
    expect(atOwnPage(root(0))).toBe(false);
    expect(atOwnPage({ routes: [{ name: "(seiten)", state: withTabAt(tabs, "studium") }] })).toBe(true);
    expect(
      atOwnPage({ index: 1, routes: [{ name: "(seiten)", state: withTabAt(tabs, "studium") }, { name: "mail-neu" }] }),
    ).toBe(false);
    expect(atOwnPage(undefined)).toBe(false);
  });
});
