import { describe, expect, it } from "vitest";
import { deepLinkStack, replacedPath } from "../apps/mobile/src/ui/pages";
import { SCREENS } from "./screens.mjs";
import { kindOf } from "./shot-pool.mjs";
import { stackFor, warmable } from "./shot-route.mjs";
import { parseArgs } from "./web-args.mjs";
import { PAGE_FLAGS, PAGE_OPTIONS, pageSettings } from "./web-options.mjs";

const routeOf = (args) => {
  const at = args.lastIndexOf("--route");
  return at < 0 ? "/" : args[at + 1];
};
const ROUTES = [
  ...new Set([
    ...SCREENS.map((screen) => routeOf(screen.args)),
    "/",
    "/termine/abc",
    "/einstellungen/ki",
    "/studium/info/S100",
    "/unterlagen/neu",
    "/unterlagen/course:123",
    "/import?deck=x",
    "/wunsch?kind=feature",
  ]),
];

describe("stackFor", () => {
  it("pushes what the app's deepLinkStack pushes for every route it opens warm", () => {
    for (const route of ROUTES.filter(warmable)) expect([route, stackFor(route)]).toEqual([route, deepLinkStack(route)]);
  });
});

describe("warmable", () => {
  it("is false exactly where the app rewrites the link first", () => {
    const rewritten = ["/stundenplan", "/unterlagen", "/unterlagen/", "/unterlagen?x=1", "/unterlagen/kursseite?folder=course:1", "/unterlagen/module:S100", "/unterlagen/module%3AS100"];
    for (const route of rewritten) {
      expect(replacedPath(route)).not.toBe(route);
      expect([route, warmable(route)]).toEqual([route, false]);
    }
    for (const route of ROUTES) expect([route, warmable(route), replacedPath(route) === route]).toEqual([route, true, true]);
  });

  it("refuses a link with a scheme or two slashes", () => {
    expect(warmable("studiumautopilot://termine")).toBe(false);
    expect(warmable("//termine")).toBe(false);
  });
});

describe("kindOf", () => {
  const settings = (args) => {
    const parsed = parseArgs(args, { options: { ...PAGE_OPTIONS }, flags: { ...PAGE_FLAGS } });
    return pageSettings(parsed.options, parsed.flags);
  };

  it("is the same for two routes of the same page options", () => {
    expect(kindOf(settings(["--route", "/termine", "--date", "2026-11-16"]), "iphone", null)).toBe(kindOf(settings(["--route", "/studium/S100", "--date", "2026-11-16"]), "iphone", null));
  });

  it("differs by viewport, text size, dark, clock, day and stand-in", () => {
    const plain = kindOf(settings([]), "iphone", null);
    for (const other of [
      kindOf(settings([]), "ipad", null),
      kindOf(settings([]), "iphone", 1.35),
      kindOf(settings(["--dark"]), "iphone", null),
      kindOf(settings(["--time", "10:00"]), "iphone", null),
      kindOf(settings(["--date", "2026-11-16"]), "iphone", null),
      kindOf(settings(["--mail", "empty"]), "iphone", null),
    ]) {
      expect(other).not.toBe(plain);
    }
  });
});
