import { describe, expect, it } from "vitest";
import { BAR_TRIAL, BARS, listedOn, markedTab, pagesOf, tapped, type BarTab, type BarVersion } from "./bars";
import { EVERY_PAGE, type Tab } from "./pages";

const VERSIONS = Object.keys(BARS) as BarVersion[];
const bar = (version: BarVersion, key: BarTab["key"]) => {
  const tab = BARS[version].tabs.find((each) => each.key === key);
  if (!tab) throw new Error(`${version} has no ${key}`);
  return tab;
};

describe("the bar's versions", () => {
  it("offers the choice between them on this branch only", () => expect(BAR_TRIAL).toBe(true));

  it.each(VERSIONS)("%s: every page is in the bar or listed on a page that is, and none twice", (version) => {
    const { tabs, list } = BARS[version];
    expect(tabs).toHaveLength(5);
    const named = tabs.flatMap((tab) => tab.pages);
    const reached = [...named, ...list.pages, ...(named.includes("einstellungen") ? [] : ["einstellungen" as const])];
    expect(reached.sort()).toEqual(EVERY_PAGE.map((page) => page.tab).sort());
    for (const { tab } of EVERY_PAGE) {
      let at: Tab | null = tab;
      for (let steps = 0; at && !named.includes(at) && steps < 3; steps++) at = listedOn(version, at);
      expect(at && named.includes(at), tab).toBe(true);
    }
  });

  it("marks Mehr for a page it lists, and Heute where there is no Mehr", () => {
    expect(markedTab("a", "mensa").key).toBe("mehr");
    expect(markedTab("b", "karteikarten").key).toBe("mehr");
    expect(markedTab("c", "mensa").key).toBe("heute");
    expect(markedTab("c", "einstellungen").key).toBe("heute");
    expect(markedTab("a", "pruefungen").key).toBe("termine");
  });

  it("leads from a listed page to its list, and in C from the list to Heute", () => {
    expect(listedOn("a", "postfach")).toBe("einstellungen");
    expect(listedOn("b", "postfach")).toBeNull();
    expect(listedOn("a", "einstellungen")).toBeNull();
    expect(listedOn("c", "einstellungen")).toBe("heute");
  });
});

describe("a tap on the bar", () => {
  const tap = (version: BarVersion, key: BarTab["key"], open: Tab, last?: Tab, other = false) =>
    tapped({ version, bar: bar(version, key), open, last, other });

  it("opens the first of two pages at first, then the one used last", () => {
    expect(tap("a", "lernen", "heute")).toEqual({ tab: "lernplan", atStart: false });
    expect(tap("a", "lernen", "heute", "karteikarten")).toEqual({ tab: "karteikarten", atStart: false });
  });

  it("opens nothing where the page is open already", () => expect(tap("a", "termine", "pruefungen")).toBeNull());

  it("leads from a listed page in its own tab back to Mehr, and from elsewhere to Mehr as it was left", () => {
    expect(tap("a", "mehr", "mensa", "mensa")).toEqual({ tab: "einstellungen", atStart: true });
    expect(tap("a", "mehr", "heute", "mensa")).toEqual({ tab: "einstellungen", atStart: false });
  });

  it("always shows Heute in C, also from Mensa and after it", () => {
    expect(tap("c", "heute", "mensa", "mensa")).toEqual({ tab: "heute", atStart: true });
    expect(tap("c", "heute", "studium", "mensa")).toEqual({ tab: "heute", atStart: false });
  });

  it("leaves out the pages a programme the app doesn't have lacks", () => {
    expect(tap("a", "lernen", "heute", "lernplan", true)).toEqual({ tab: "karteikarten", atStart: false });
    expect(pagesOf(BARS.b.list.pages, true)).toEqual(["karteikarten", "mensa"]);
  });
});
