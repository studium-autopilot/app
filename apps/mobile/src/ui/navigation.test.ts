import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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
}));
vi.mock("react-native", () => ({ Platform: platform }));
vi.mock("expo-router", () => ({ router }));

const { goBack, openPage, openPageLink } = await import("./navigation");

beforeEach(() => {
  calls.length = 0;
  router.canDismiss = () => true;
  router.dismissAll = () => void calls.push("dismissAll");
  router.push = (href, options) => void calls.push(`push ${href}${options ? ` ${JSON.stringify(options)}` : ""}`);
  router.canGoBack = () => true;
  router.back = () => void calls.push("back");
  router.replace = (href) => void calls.push(`replace ${href}`);
});

describe("goBack", () => {
  it("goes back where there is a history", () => {
    goBack("/karteikarten");
    expect(calls).toEqual(["back"]);
  });

  it("opens the fallback where a screen opened without a history, Heute by default", () => {
    router.canGoBack = () => false;
    goBack("/karteikarten");
    goBack();
    expect(calls).toEqual(["replace /karteikarten", "replace /"]);
  });
});

describe("a page from ≡", () => {
  it("on Android sits straight on Heute: the history goes back to Heute, then the page is pushed, never moved up (A1-1)", () => {
    platform.OS = "android";
    openPage("/termine");
    expect(calls).toEqual(["dismissAll", "push /termine"]);
  });

  it("on Android from Heute itself is only pushed, and Heute only goes back", () => {
    platform.OS = "android";
    router.canDismiss = () => false;
    openPage("/studium");
    expect(calls).toEqual(["push /studium"]);
    router.canDismiss = () => true;
    calls.length = 0;
    openPage("/");
    expect(calls).toEqual(["dismissAll"]);
  });

  it("on iOS and the web moves to the top of the history, and Heute goes back", () => {
    for (const os of ["ios", "web"]) {
      platform.OS = os;
      calls.length = 0;
      openPage("/termine");
      openPage("/");
      expect(calls, os).toEqual(['push /termine {"dangerouslySingular":true}', "dismissAll"]);
    }
  });
});

describe("a link to a ≡ page inside another page", () => {
  it("on Android is a plain push: back returns to the page the link is on, not to Heute (A120)", () => {
    platform.OS = "android";
    openPageLink("/kontakte");
    expect(calls).toEqual(["push /kontakte"]);
  });

  it("on iOS and the web opens as from ≡", () => {
    for (const os of ["ios", "web"]) {
      platform.OS = os;
      calls.length = 0;
      openPageLink("/kontakte");
      expect(calls, os).toEqual(['push /kontakte {"dangerouslySingular":true}']);
    }
  });

  it("goes through openPageLink: openPage is for ≡ and Heute's tiles only, where back to Heute is the origin", () => {
    const src = fileURLToPath(new URL("../", import.meta.url));
    const callers = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && /\bopenPage\(/.test(readFileSync(`${src}${file}`, "utf8")))
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => file !== "ui/navigation.tsx" && !file.startsWith("screens/shell/NavControls") && !file.startsWith("screens/today/"));
    expect(callers).toEqual([]);
  });
});
