import { describe, expect, it } from "vitest";
import { closestPage, deepLinkStack, openInMenu, PAGES, replacedPath } from "./pages";

describe("pages routing safety", () => {
  it("opens an old link to Anmeldungen on Termine at the registrations that run", () => {
    for (const link of ["/anmeldungen", "studiumautopilot://anmeldungen", "/anmeldungen/?von=widget"])
      expect(replacedPath(link), link).toBe("/termine?ab=laeuft");
    expect(deepLinkStack("/anmeldungen")).toEqual(["/termine?ab=laeuft"]);
    expect(PAGES.map((page) => page.href)).not.toContain("/anmeldungen");
  });

  it("survives broken percent-escapes in module paths without throwing", () => {
    expect(openInMenu("/studium/%E0%A4%A")).toEqual({ page: "/studium", module: null });
    expect(openInMenu("/studium/info/%")).toEqual({ page: "/studium", module: null });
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
    expect(deepLinkStack("/unterlagen/kursseite?folder=../abgleich")).toEqual(["/studium"]);
  });

  it("leads an address no screen has to the page it lies under, or Heute", () => {
    const where = [
      "/termine/a/b",
      "/einstellungen/x/y",
      "/unterlagen/a/b",
      "/anmeldungen/x",
      "/gibt-es-nicht",
      "/uni-login/x",
      "/",
    ];
    expect(where.map(closestPage)).toEqual([
      "/termine",
      "/einstellungen",
      "/studium",
      "/termine?ab=laeuft",
      "/",
      "/",
      "/",
    ]);
  });

  it("redirects legacy paths and preserves Obsidian onboarding links with all query params", () => {
    expect(replacedPath("studiumautopilot://stundenplan")).toBe("/");
    expect(replacedPath("/unterlagen/module:S100")).toBe("/studium/S100");
    expect(replacedPath("/unterlagen/kursseite?folder=course:3000")).toBe("/unterlagen/course:3000");
    const link = "studiumautopilot://einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&vorname=Kim";
    expect(replacedPath(link)).toBe(link);
  });
});
