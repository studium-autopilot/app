import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { exportFile } from "./protocol";
import { isAppUrl, navigationOf, windowOptions } from "./window";

const ROOT = join("C:", "app", "web");

describe("the app's pages", () => {
  it("come only from the web export: a path out of it is a route (index.html), never a file elsewhere", () => {
    expect(exportFile(ROOT, "/_expo/static/js/web/entry-1.js")).toBe(join(ROOT, "_expo", "static", "js", "web", "entry-1.js"));
    expect(exportFile(ROOT, "/unterlagen/neu")).toBeNull();
    for (const path of ["/../secrets.json", "/%2e%2e/%2e%2e/secrets.json", "/..%5c..%5cwin.ini", "/C:/Windows/win.ini", "/%00.js", "/%E0%A4%A"]) {
      expect(exportFile(ROOT, path), path).toBeNull();
    }
  });

  it("run in a window without Node: context isolation, no Node integration, sandboxed", () => {
    expect(windowOptions("preload.cjs").webPreferences).toMatchObject({ contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false });
    expect([isAppUrl("app://studium/"), isAppUrl("app://studium.evil/"), isAppUrl("https://ovidius.uni-tuebingen.de/")]).toEqual([true, false, false]);
  });

  it("stay on the app's origin: a web link goes to the browser, anything else is refused", () => {
    for (const switches of [true, false]) {
      expect(navigationOf("app://studium/termine", switches)).toBe("stay");
      expect(navigationOf("https://ovidius.uni-tuebingen.de/ilias.php", switches)).toBe("browser");
      for (const url of ["app://studium.evil/", "file:///C:/Windows/win.ini", "http://ovidius.uni-tuebingen.de/", "javascript:alert(1)", "devtools://devtools/"]) {
        expect(navigationOf(url, switches), url).toBe("refuse");
      }
    }
  });

  it("carry the web harness's query only in a build that takes launch switches", () => {
    expect(navigationOf("app://studium/?saDemo=1&saDate=2026-11-16", true)).toBe("stay");
    for (const url of ["app://studium/?saDemo=worst", "app://studium/termine?saNetwork=outside", "app://studium?saDesktop=1"]) {
      expect(navigationOf(url, false), url).toBe("refuse");
    }
  });
});
