import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CONTENT_SECURITY_POLICY, DRAWING_POLICY, exportFile, serveExport } from "./protocol";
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
    const serve = serveExport(root, root, { fetch: async () => new Response("x", { status: 200 }) }, false);
    expect((await serve(new Request("app://studium/?saDemo=1"))).status).toBe(404);
    expect((await serve(new Request("app://studium/termine"))).status).toBe(200);
    expect((await serve(new Request("app://studium/_expo/entry.js?v=1"))).status).toBe(200);
  });

  it("lets only the drawing worker's own file run WebAssembly, and no file run `eval` or reach another host", async () => {
    expect(CONTENT_SECURITY_POLICY.split("; ")).toEqual([
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' blob:",
      "media-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-src 'none'",
      "frame-ancestors 'none'",
    ]);
    expect(DRAWING_POLICY.split("; ")).toEqual([
      "default-src 'none'",
      "script-src 'self' 'wasm-unsafe-eval'",
      "connect-src 'self'",
    ]);
    const base = mkdtempSync(join(tmpdir(), "sa-desktop-policy-"));
    root = join(base, "web");
    const js = join(root, "_expo", "static", "js", "web");
    const files = ["groundWorker-0a1b2c.js", "index-0a1b2c.js", "groundWorker-0a1b2c.js.map", "otherWorker-0a1b2c.js"];
    mkdirSync(js, { recursive: true });
    for (const file of files) writeFileSync(join(js, file), "1");
    writeFileSync(join(root, "index.html"), "<!doctype html>");
    const serve = serveExport(root, base, { fetch: async () => new Response("x", { status: 200 }) }, false);
    const policyOf = async (path: string) => {
      const { headers } = await serve(new Request(`app://studium${path}`));
      expect(headers.get("x-content-type-options"), path).toBe("nosniff");
      return headers.get("content-security-policy");
    };
    const at = "/_expo/static/js/web/";
    expect(await policyOf(`${at}groundWorker-0a1b2c.js`)).toBe(DRAWING_POLICY);
    // A page of the app, whatever its address says, keeps the page's.
    const pages = ["/", "/termine", `${at}groundWorker-0a1b2c.html`];
    for (const path of [...pages, ...files.slice(1).map((file) => at + file)])
      expect(await policyOf(path), path).toBe(CONTENT_SECURITY_POLICY);
  });

  it("serves the system's face by two names, and nothing else from there", async () => {
    const base = mkdtempSync(join(tmpdir(), "sa-desktop-fonts-"));
    root = join(base, "web");
    const fonts = join(base, "Fonts");
    for (const folder of [root, fonts]) mkdirSync(folder);
    writeFileSync(join(root, "index.html"), "<!doctype html>");
    for (const file of ["segoeui.ttf", "seguisb.ttf", "arial.ttf"]) writeFileSync(join(fonts, file), "1");
    const asked: string[] = [];
    const net = { fetch: async (url: string) => (asked.push(url), new Response("x", { status: 200 })) };
    const serve = serveExport(root, fonts, net, false);
    const status = async (path: string) => (await serve(new Request(`app://studium${path}`))).status;
    expect(await status("/_system/segoe-ui.ttf")).toBe(200);
    expect(await status("/_system/segoe-ui-semibold.ttf")).toBe(200);
    expect(asked.map((url) => url.split("/").pop())).toEqual(["segoeui.ttf", "seguisb.ttf"]);
    for (const path of ["/_system/arial.ttf", "/_system/../Fonts/arial.ttf", "/_system/segoe-ui.ttf/../arial.ttf"])
      expect(await status(path), path).toBe(404);
    rmSync(join(fonts, "segoeui.ttf"));
    expect(await status("/_system/segoe-ui.ttf")).toBe(404);
  });

  it("enforces sandbox/isolation/no-devTools, blocks webviews/redirects, and allowlists external URLs", () => {
    expect(windowOptions("preload.cjs").webPreferences).toMatchObject({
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
