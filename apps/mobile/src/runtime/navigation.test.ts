import { beforeEach, describe, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ OS: "ios" }));
const calls: string[] = [];
const router = vi.hoisted(() => ({
  canDismiss: (): boolean => true,
  dismissAll: () => {},
  push: (_href: string, _options?: object) => {},
  canGoBack: (): boolean => true,
  back: () => {},
  replace: (_href: string) => {},
  setParams: (_params: object) => {},
}));
vi.mock("react-native", () => ({ Platform: platform }));
vi.mock("expo-router", () => ({ router }));

const { goBack, openAgain, openPage, openPageLink } = await import("./navigation");

beforeEach(() => {
  calls.length = 0;
  router.canDismiss = () => true;
  router.dismissAll = () => void calls.push("dismissAll");
  router.push = (href, options) => void calls.push(`push ${href}${options ? ` ${JSON.stringify(options)}` : ""}`);
  router.canGoBack = () => true;
  router.back = () => void calls.push("back");
  router.replace = (href) => void calls.push(`replace ${href}`);
  router.setParams = (params) => void calls.push(`without ${Object.keys(params).join(" ")}`);
});

describe("navigation", () => {
  it("falls back to replace when there is no back history", () => {
    goBack("/karteikarten");
    router.canGoBack = () => false;
    goBack("/karteikarten");
    goBack();
    expect(calls).toEqual(["back", "replace /karteikarten", "replace /"]);
  });

  it("on Android resets to Heute for menu pages (openPage) but pushes in-page links (openPageLink)", () => {
    platform.OS = "android";
    openPage("/termine");
    openPageLink("/kontakte");
    openPage("/");
    expect(calls).toEqual(["dismissAll", "push /termine", "push /kontakte?von=link", "dismissAll"]);
  });

  it("on Android keeps the open page without the topic or mail chosen on it, and opens one from a link anew as ≡'s own", () => {
    platform.OS = "android";
    openAgain("/einstellungen", false);
    expect(calls).toEqual(["without thema uid ordner"]);
    calls.length = 0;
    openAgain("/kontakte", true);
    expect(calls).toEqual(["dismissAll", "push /kontakte"]);
  });

  it("on iOS and web opens the open page again, which keeps it and drops a link's parameters", () => {
    for (const os of ["ios", "web"]) {
      platform.OS = os;
      calls.length = 0;
      openAgain("/termine", false);
      openAgain("/kontakte", true);
      expect(calls, os).toEqual([
        'push /termine {"dangerouslySingular":true}',
        'push /kontakte {"dangerouslySingular":true}',
      ]);
    }
  });

  it("on iOS and web uses dangerouslySingular for both, and a link says that it was one", () => {
    for (const os of ["ios", "web"]) {
      platform.OS = os;
      calls.length = 0;
      openPage("/termine");
      openPageLink("/kontakte");
      openPageLink("/pruefungen?pruefung=1");
      expect(calls, os).toEqual([
        'push /termine {"dangerouslySingular":true}',
        'push /kontakte?von=link {"dangerouslySingular":true}',
        'push /pruefungen?pruefung=1&von=link {"dangerouslySingular":true}',
      ]);
    }
  });
});
