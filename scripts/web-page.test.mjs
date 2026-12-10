import { describe, expect, it } from "vitest";
import { PAGE_FLAGS, PAGE_OPTIONS, pageSettings } from "./web-options.mjs";
import { clockStart, pageQuery, shotName, shotRoute, sizeOf } from "./web-page.mjs";

describe("the page side of the harness", () => {
  it("names a shot set after the viewport and the route", () => {
    expect(shotName("iphone", "/")).toBe("iphone");
    expect(shotName("ipad", "/studium/S100")).toBe("ipad_studium_S100");
    expect(shotName("iphone", "/debug-widgets?part=week")).toBe("iphone_debug_widgets_part_week");
  });

  it("reads a --resize value as a viewport's size or WxH", () => {
    expect(sizeOf("ipad-narrow")).toEqual({ width: 400, height: 640 });
    expect(sizeOf("500x700")).toEqual({ width: 500, height: 700 });
    expect(sizeOf("wide")).toBeNull();
  });

  it("takes --time as Berlin wall time, in winter and in summer", () => {
    expect(new Date(clockStart("2026-11-16", ["14", "00"])).toISOString()).toBe("2026-11-16T13:00:00.000Z");
    expect(new Date(clockStart("2026-07-01", ["9", "30"])).toISOString()).toBe("2026-07-01T07:30:00.000Z");
    expect(clockStart("2026-11-16", null)).toBeNull();
  });

  it("opens the app with the page options in its query", () => {
    const settings = pageSettings({ ...PAGE_OPTIONS, route: "/mensa", date: "2026-11-16", network: "outside" }, { ...PAGE_FLAGS });
    expect(String(pageQuery(settings, null))).toBe("saDemo=1&saRoute=%2Fmensa&saDate=2026-11-16&saNetwork=outside");
    const first = pageSettings({ ...PAGE_OPTIONS, demo: "worst" }, { ...PAGE_FLAGS, "no-demo": true });
    expect(String(pageQuery(first, 1.35))).toBe("saDemo=0&saFontScale=1.35");
    const scenarios = pageSettings({ ...PAGE_OPTIONS, route: "/postfach", central: "stale", mensa: "partial", mail: "no-copy" }, { ...PAGE_FLAGS });
    expect(String(pageQuery(scenarios, null))).toBe("saDemo=1&saRoute=%2Fpostfach&saCentral=stale&saMensa=partial&saMail=no-copy");
    const reminder = pageSettings({ ...PAGE_OPTIONS }, { ...PAGE_FLAGS, "assistant-reminder": true });
    expect(String(pageQuery(reminder, null))).toBe("saDemo=1&saRoute=%2F&saReminder=1");
    // Heute's App Store card on a frozen binary (`installedRuntime.web.ts`).
    const frozen = pageSettings({ ...PAGE_OPTIONS, runtime: "4" }, { ...PAGE_FLAGS });
    expect(String(pageQuery(frozen, null))).toBe("saDemo=1&saRoute=%2F&saRuntime=4");
    // The Windows app's screens, on the demo and on the first start (`desktopPlatform.web.ts`).
    const desktop = pageSettings({ ...PAGE_OPTIONS, route: "/einstellungen" }, { ...PAGE_FLAGS, desktop: true });
    expect(String(pageQuery(desktop, null))).toBe("saDemo=1&saRoute=%2Feinstellungen&saDesktop=1");
    const firstStart = pageSettings({ ...PAGE_OPTIONS, route: "/" }, { ...PAGE_FLAGS, desktop: true, "no-demo": true });
    expect(String(pageQuery(firstStart, 1.35))).toBe("saDemo=0&saDesktop=1&saFontScale=1.35");
    const bundled = pageSettings({ ...PAGE_OPTIONS, central: "bundled" }, { ...PAGE_FLAGS, "no-demo": true });
    expect(String(pageQuery(bundled, null))).toBe("saDemo=0&saCentral=bundled");
    const done = pageSettings({ ...PAGE_OPTIONS, route: "/studium", demo: "done" }, { ...PAGE_FLAGS });
    expect(String(pageQuery(done, null))).toBe("saDemo=1&saStudent=done&saRoute=%2Fstudium");
    const doneFirst = pageSettings({ ...PAGE_OPTIONS, demo: "done" }, { ...PAGE_FLAGS, "no-demo": true });
    expect(String(pageQuery(doneFirst, null))).toBe("saDemo=0");
  });

  it("opens a route without the demo as a link the app starts from, named after its path alone", () => {
    const link = pageSettings({ ...PAGE_OPTIONS, route: "/einrichtung?von=obsidian&v=1" }, { ...PAGE_FLAGS, "no-demo": true });
    expect(String(pageQuery(link, null))).toBe("von=obsidian&v=1&saDemo=0");
    expect(shotRoute(link)).toBe("/einrichtung");
    const demo = pageSettings({ ...PAGE_OPTIONS, route: "/studium/S100" }, { ...PAGE_FLAGS });
    expect(shotRoute(demo)).toBe("/studium/S100");
  });
});
