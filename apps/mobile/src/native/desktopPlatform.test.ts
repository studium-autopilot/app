import { afterEach, describe, expect, it, vi } from "vitest";
import { desktopScreens as screensOnPhone, insideDesktopApp as onPhone } from "./desktopPlatform";
import { insideDesktopApp as onWeb } from "./desktopPlatform.web";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("inside the Windows app", () => {
  it("only where the preload handed over the bridge; never in the iOS app", () => {
    expect(onWeb()).toBe(false);
    vi.stubGlobal("window", {});
    expect(onWeb()).toBe(false);
    vi.stubGlobal("window", { studiumDesktop: { version: 1 } });
    expect(onWeb()).toBe(true);
    expect(onPhone()).toBe(false);
  });
});

/** The web module as a page with `search` in its address and the bridge or not loads it. */
async function webScreens(search: string, bridge: boolean): Promise<() => boolean> {
  vi.resetModules();
  vi.stubGlobal("window", { location: { search }, ...(bridge ? { studiumDesktop: { version: 1 } } : {}) });
  return (await import("./desktopPlatform.web")).desktopScreens;
}

describe("the Windows app's screens", () => {
  it("show inside it, and in the web harness asked for them; never in the iOS app", async () => {
    expect(screensOnPhone()).toBe(false);
    expect((await webScreens("", true))()).toBe(true);
    expect((await webScreens("?saDemo=1&saDesktop=1", false))()).toBe(true);
    expect((await webScreens("?saDemo=1", false))()).toBe(false);
    expect((await webScreens("?saDesktop=0", false))()).toBe(false);
  });

  it("keep the harness's answer from the page's first address, which the router changes later", async () => {
    vi.resetModules();
    const location = { search: "?saDesktop=1" };
    vi.stubGlobal("window", { location });
    const { desktopScreens } = await import("./desktopPlatform.web");
    location.search = "";
    expect(desktopScreens()).toBe(true);
  });
});

describe("Darstellung in the Windows app", () => {
  it("goes to the window, whose appearance react-native-web's useColorScheme follows; outside the app and on iOS nowhere", async () => {
    const asked: string[] = [];
    vi.resetModules();
    vi.stubGlobal("window", { location: { search: "" }, studiumDesktop: { version: 1, window: { setAppearance: async (a: string) => void asked.push(a) } } });
    const { setWindowAppearance } = await import("./desktopPlatform.web");
    setWindowAppearance("dark");
    setWindowAppearance("system");
    expect(asked).toEqual(["dark", "system"]);
    vi.stubGlobal("window", { location: { search: "?saDesktop=1" } });
    expect(() => setWindowAppearance("light")).not.toThrow();
    const { setWindowAppearance: onPhoneAppearance } = await import("./desktopPlatform");
    expect(onPhoneAppearance("dark")).toBeUndefined();
  });
});

describe("the Windows app's window size (Darstellung › Größe)", () => {
  it("is asked of the window; outside the app and on iOS there is none", async () => {
    const asked: string[] = [];
    vi.resetModules();
    vi.stubGlobal("window", { location: { search: "" }, studiumDesktop: { version: 1, window: { zoom: async (c: string) => (asked.push(c), { percent: 125, smaller: true, larger: true }) } } });
    const { windowZoom } = await import("./desktopPlatform.web");
    expect(await windowZoom("in")).toEqual({ percent: 125, smaller: true, larger: true });
    expect((await windowZoom("get"))?.percent).toBe(125);
    expect(asked).toEqual(["in", "get"]);
    vi.resetModules();
    vi.stubGlobal("window", { location: { search: "?saDesktop=1" } });
    expect(await (await import("./desktopPlatform.web")).windowZoom("in")).toBeNull();
    expect(await (await import("./desktopPlatform")).windowZoom("in")).toBeNull();
  });
});
