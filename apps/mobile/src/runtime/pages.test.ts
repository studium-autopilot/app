import { describe, expect, it } from "vitest";
import { inOwnTab, inTab, openInMenu, PAGES, replacedPath, startAddress } from "./pages";

describe("pages routing safety", () => {
  it("opens an old link to Anmeldungen on Termine at the registrations that run", () => {
    for (const link of ["/anmeldungen", "studiumautopilot://anmeldungen", "/anmeldungen/?von=widget"])
      expect(replacedPath(link), link).toBe("/termine?ab=laeuft");
    expect(startAddress("/anmeldungen")).toBe("/(termine)/termine?ab=laeuft");
    expect(PAGES.map((page) => page.href)).not.toContain("/anmeldungen");
  });

  it("survives broken percent-escapes in module paths without throwing", () => {
    const segments = ["(seiten)", "(studium)", "studium", "[code]"];
    expect(openInMenu(segments, "/studium/%E0%A4%A")).toEqual({ page: "/studium", module: null });
    expect(openInMenu(segments, "/studium/info/%")).toEqual({ page: "/studium", module: null });
  });

  it("marks the tab that is open, whatever lies over its page, and the module only in Studium", () => {
    const open = (tab: string, path: string) => openInMenu(["(seiten)", `(${tab})`], path);
    expect(open("heute", "/pruefungen")).toEqual({ page: "/", module: null });
    expect(open("heute", "/studium/B180")).toEqual({ page: "/", module: null });
    expect(open("studium", "/studium/B180")).toEqual({ page: null, module: "B180" });
    expect(open("studium", "/studium/info/B180")).toEqual({ page: null, module: "B180" });
    expect(open("studium", "/studium/suche")).toEqual({ page: "/studium", module: null });
    expect(openInMenu(["mail-neu"], "/mail-neu")).toEqual({ page: null, module: null });
  });

  it("opens a link that starts the app in its page's own tab, and one without a tab over Heute", () => {
    expect(startAddress("/studium/B180")).toBe("/(studium)/studium/B180");
    expect(startAddress("/termine/own%3Aabc")).toBe("/(termine)/termine/own%3Aabc");
    expect(startAddress("/pruefungen?pruefung=x")).toBe("/(pruefungen)/pruefungen?pruefung=x");
    expect(startAddress("/unterlagen/neu")).toBe("/unterlagen/neu");
    expect(startAddress("/aenderungen")).toBe("/aenderungen");
    for (const home of ["/", "/stundenplan"]) expect(startAddress(home), home).toBeNull();
    expect(inOwnTab("/")).toBe("/(heute)");
  });

  it("opens a link in the running app over the open tab's page, a sheet over every tab, and Heute only in its own", () => {
    expect(inTab("termine", "/studium/B180")).toBe("/(termine)/studium/B180");
    expect(inTab("termine", "/aenderungen")).toBe("/(termine)/aenderungen");
    expect(inTab("termine", "/uni-login")).toBe("/uni-login");
    expect(inTab("termine", "/")).toBe("/(heute)");
  });

  it("never lets a Kursseite folder escape Unterlagen via path traversal or broken escapes", () => {
    for (const bad of [
      "/unterlagen/kursseite?folder=../abgleich",
      "studiumautopilot://unterlagen/kursseite?folder=../eigener-server",
      "/unterlagen/kursseite?folder=..",
      "/unterlagen/kursseite?folder=.",
      "/unterlagen/kursseite?folder=%2E%2E",
      "/unterlagen/kursseite?folder=..%2Fabgleich",
      "/unterlagen/kursseite?folder=%E0%A4%A",
      "/unterlagen/module:..",
    ]) {
      expect(replacedPath(bad), bad).toBe("/studium");
    }
    expect(startAddress("/unterlagen/kursseite?folder=../abgleich")).toBe("/(studium)/studium");
  });

  it("redirects legacy paths and preserves Obsidian onboarding links with all query params", () => {
    expect(replacedPath("studiumautopilot://stundenplan")).toBe("/");
    expect(replacedPath("/unterlagen/module:S100")).toBe("/studium/S100");
    expect(replacedPath("/unterlagen/kursseite?folder=course:3000")).toBe("/unterlagen/course:3000");
    const link = "studiumautopilot://einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&vorname=Kim";
    expect(replacedPath(link)).toBe(link);
  });
});
