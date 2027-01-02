import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { exportFile, serveExport } from "./protocol";
import { guardContents, isAppUrl, navigationOf, openOutside, windowOptions, type GuardedContents } from "./window";

let root = "";
afterEach(() => {
  if (root) rmSync(join(root, ".."), { recursive: true, force: true });
  root = "";
});

describe("window and protocol sandbox", () => {
  it("confines web export reads to export root and refuses release page queries", async () => {
    const ROOT = join("C:", "app", "web");
    for (const bad of ["/../secrets.json", "/%2e%2e/secrets.json", "/..%5cwin.ini", "/C:/Windows/win.ini", "/%00.js"]) {
      expect(exportFile(ROOT, bad), bad).toBeNull();
    }
    root = join(mkdtempSync(join(tmpdir(), "sa-desktop-export-")), "web");
    mkdirSync(join(root, "_expo"), { recursive: true });
    writeFileSync(join(root, "index.html"), "<!doctype html>");
    writeFileSync(join(root, "_expo", "entry.js"), "1");
    const serve = serveExport(root, { fetch: async () => new Response("x", { status: 200 }) }, false);
    expect((await serve(new Request("app://studium/?saDemo=1"))).status).toBe(404);
    expect((await serve(new Request("app://studium/termine"))).status).toBe(200);
    expect((await serve(new Request("app://studium/_expo/entry.js?v=1"))).status).toBe(200);
  });

  it("enforces sandbox/isolation/no-devTools, blocks webviews/redirects, and allowlists external URLs", () => {
    expect(windowOptions("preload.cjs", 1).webPreferences).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      devTools: false,
    });
    expect([isAppUrl("app://studium/"), isAppUrl("app://studium.evil/")]).toEqual([true, false]);
    expect(navigationOf("app://studium/?saDemo=1", false)).toBe("refuse");
    expect(navigationOf("javascript:alert(1)", false)).toBe("refuse");

    const listeners = new Map<string, (event: { preventDefault(): void }, url: string) => void>();
    const contents = {
      on: (name: string, listener: never) => (listeners.set(name, listener), contents),
      setWindowOpenHandler: () => undefined,
    } as unknown as GuardedContents;
    const opened: string[] = [];
    guardContents(contents, false, async (url) => void opened.push(url));
    const fire = (name: string, url = "") => {
      let prevented = false;
      listeners.get(name)?.({ preventDefault: () => void (prevented = true) }, url);
      return prevented;
    };
    expect([
      fire("will-attach-webview"),
      fire("will-redirect", "https://evil.example/"),
      fire("will-navigate", "file:///C:/Windows/win.ini"),
    ]).toEqual([true, true, true]);
    expect(fire("will-navigate", "https://ovidius.uni-tuebingen.de/")).toBe(true);
    expect(opened).toEqual(["https://ovidius.uni-tuebingen.de/"]);

    const ext: string[] = [];
    const open = openOutside(async (url) => void ext.push(url));
    for (const bad of [
      "file:///C:/Windows/System32/calc.exe",
      "https://example.org/a b",
      "https://user:pass@example.org/",
      "mailto:-oProxyCommand=calc@example.org",
      "mailto:a@b.example?attach=x",
    ]) {
      expect(open({ url: bad }), bad).toEqual({ action: "deny" });
    }
    expect(ext).toEqual([]);
    open({ url: "mailto:a.b-c@example.org" });
    expect(ext).toEqual(["mailto:a.b-c@example.org"]);
  });
});
