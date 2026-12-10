import { describe, expect, it } from "vitest";
import { deepLinkStack, openInMenu, PAGES, replacedPath } from "./pages";

describe("openInMenu", () => {
  it("highlights the page a screen lies under", () => {
    expect(openInMenu("/")).toEqual({ page: "/", module: null });
    expect(openInMenu("/pruefungen")).toEqual({ page: "/pruefungen", module: null });
    expect(openInMenu("/termine/central-42")).toEqual({ page: "/termine", module: null });
  });

  it("highlights Einstellungen, a page since ≡ lists it, not a modal over the page before", () => {
    expect(openInMenu("/einstellungen")).toEqual({ page: "/einstellungen", module: null });
  });

  it("highlights the module on a module screen, not Studium", () => {
    expect(openInMenu("/studium")).toEqual({ page: "/studium", module: null });
    expect(openInMenu("/studium/B110")).toEqual({ page: null, module: "B110" });
    expect(openInMenu("/studium/musterplan")).toEqual({ page: "/studium", module: null });
    expect(openInMenu("/studium/suche")).toEqual({ page: "/studium", module: null });
  });

  it("highlights Mensa and Kontakte & Orte in the menu's last section", () => {
    expect(openInMenu("/mensa")).toEqual({ page: "/mensa", module: null });
    expect(openInMenu("/kontakte")).toEqual({ page: "/kontakte", module: null });
    expect(PAGES.slice(-2).map((page) => page.label)).toEqual(["Mensa", "Kontakte & Orte"]);
  });

  it("highlights the module on its Modulinfo, not a module named info", () => {
    expect(openInMenu("/studium/info/B110")).toEqual({ page: null, module: "B110" });
    expect(openInMenu("/studium/info/B%20110")).toEqual({ page: null, module: "B 110" });
    expect(openInMenu("/studium/info")).toEqual({ page: "/studium", module: null });
  });

  it("survives a module path with broken escapes", () => {
    expect(() => openInMenu("/studium/%E0%A4%A")).not.toThrow();
    expect(openInMenu("/studium/%E0%A4%A")).toEqual({ page: "/studium", module: null });
    expect(openInMenu("/studium/info/%")).toEqual({ page: "/studium", module: null });
  });

  it("highlights nothing for a screen outside the pages", () => {
    expect(openInMenu("/debug-widgets")).toEqual({ page: null, module: null });
  });
});

describe("deepLinkStack", () => {
  it("opens a page by itself and a detail on top of its page", () => {
    expect(deepLinkStack("/")).toEqual([]);
    expect(deepLinkStack("/pruefungen")).toEqual(["/pruefungen"]);
    expect(deepLinkStack("/studium/B110")).toEqual(["/studium", "/studium/B110"]);
    expect(deepLinkStack("/unterlagen/kursseite?folder=module:S100")).toEqual(["/studium", "/studium/S100"]);
    expect(deepLinkStack("/unterlagen/neu")).toEqual(["/unterlagen/neu"]);
  });

  it("opens Heute, where the week is, for the Stundenplan page that is gone", () => {
    expect(deepLinkStack("/stundenplan")).toEqual([]);
  });

  it("opens a topic of Einstellungen on the list, so back leads to the list", () => {
    expect(deepLinkStack("/einstellungen/mitteilungen")).toEqual(["/einstellungen", "/einstellungen/mitteilungen"]);
    expect(openInMenu("/einstellungen/darstellung")).toEqual({ page: "/einstellungen", module: null });
  });

  it("opens other screens directly", () => {
    expect(deepLinkStack("/einstellungen")).toEqual(["/einstellungen"]);
    expect(deepLinkStack("/debug-widgets?part=week")).toEqual(["/debug-widgets?part=week"]);
  });
});

describe("replacedPath", () => {
  it("sends links to the Stundenplan to Heute, from the app's scheme or a path", () => {
    expect(replacedPath("studiumautopilot://stundenplan")).toBe("/");
    expect(replacedPath("studiumautopilot:///stundenplan?woche=3")).toBe("/");
    expect(replacedPath("/stundenplan")).toBe("/");
    expect(PAGES.some((p) => (p.href as string) === "/stundenplan")).toBe(false);
  });

  it("sends links to Unterlagen to Studium, a module's folder and Kursseite to the module's page", () => {
    expect(replacedPath("/unterlagen")).toBe("/studium");
    expect(replacedPath("studiumautopilot://unterlagen?x=1")).toBe("/studium");
    expect(replacedPath("/unterlagen/module:S100")).toBe("/studium/S100");
    expect(replacedPath("/unterlagen/module%3AB110")).toBe("/studium/B110");
    expect(replacedPath("/unterlagen/kursseite?folder=module:S100")).toBe("/studium/S100");
    expect(replacedPath("/unterlagen/kursseite?folder=course:3000")).toBe("/unterlagen/course:3000");
    expect(replacedPath("/unterlagen/kursseite")).toBe("/studium");
    expect(replacedPath("/unterlagen/kursseite?folder=")).toBe("/studium");
    expect(PAGES.some((p) => (p.href as string) === "/unterlagen")).toBe(false);
  });

  it("never lets a Kursseite's folder leave Unterlagen", () => {
    expect(replacedPath("/unterlagen/kursseite?folder=../abgleich")).toBe("/studium");
    expect(replacedPath("studiumautopilot://unterlagen/kursseite?folder=../eigener-server")).toBe("/studium");
    expect(replacedPath("/unterlagen/kursseite?folder=..")).toBe("/studium");
    expect(replacedPath("/unterlagen/kursseite?folder=.")).toBe("/studium");
    expect(replacedPath("/unterlagen/kursseite?folder=%2E%2E")).toBe("/studium");
    expect(replacedPath("/unterlagen/kursseite?folder=..%2Fabgleich")).toBe("/studium");
    expect(replacedPath("/unterlagen/kursseite?folder=%E0%A4%A")).toBe("/studium");
    expect(replacedPath("/unterlagen/module:..")).toBe("/studium");
    expect(deepLinkStack("/unterlagen/kursseite?folder=../abgleich")).toEqual(["/studium"]);
  });

  it("leaves every other link alone", () => {
    expect(replacedPath("/unterlagen/1100")).toBe("/unterlagen/1100");
    expect(replacedPath("/unterlagen/neu")).toBe("/unterlagen/neu");
    expect(replacedPath("studiumautopilot://termine")).toBe("studiumautopilot://termine");
    expect(replacedPath("/stundenplaene")).toBe("/stundenplaene");
    expect(replacedPath("/sitzung?series=a&date=2026-11-11")).toBe("/sitzung?series=a&date=2026-11-11");
  });

  it("keeps the first start's link from Obsidian with every parameter (`+native-intent.tsx`)", () => {
    const link = "studiumautopilot://einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&beginn=WS%202025%2F26&variante=economics&vorname=Kim&zielnote=1%2C7&kennung=zxabc01";
    expect(replacedPath(link)).toBe(link);
  });
});
