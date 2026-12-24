import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
const router = vi.hoisted(() => ({
  push: (_href: unknown) => {},
  canGoBack: (): boolean => true,
  back: () => {},
  replace: (_href: string, _options?: object) => {},
}));
vi.mock("expo-router", () => ({ router }));

const { goBack, openFromMenu, openModule, openPage, openPageLink } = await import("./navigation");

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
});
