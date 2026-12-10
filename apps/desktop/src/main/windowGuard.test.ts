import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { exportFile, serveExport } from "./protocol";
import { guardContents, openOutside, windowOptions, type GuardedContents } from "./window";

let root = "";
afterEach(() => {
  if (root) rmSync(join(root, ".."), { recursive: true, force: true });
  root = "";
});

/** A web export on disk and a `net.fetch` that reads it, as Electron's does for `file://`. */
function served(switches: boolean) {
  root = join(mkdtempSync(join(tmpdir(), "sa-desktop-export-")), "web");
  mkdirSync(join(root, "_expo"), { recursive: true });
  writeFileSync(join(root, "index.html"), "<!doctype html>");
  writeFileSync(join(root, "_expo", "entry.js"), "1");
  writeFileSync(join(root, "..notes.js"), "2");
  const net = { fetch: async () => new Response("x", { status: 200 }) };
  const serve = serveExport(root, net, switches);
  return async (url: string) => (await serve(new Request(url))).status;
}

describe("the release's pages", () => {
  it("are never served with a query: a page can't put the web harness's switches into its address and reload", async () => {
    const serve = served(false);
    for (const url of ["app://studium/?saDemo=1", "app://studium/termine?saDate=2026-11-16", "app://studium/index.html?x"]) {
      expect(await serve(url), url).toBe(404);
    }
    expect(await serve("app://studium/")).toBe(200);
    expect(await serve("app://studium/termine")).toBe(200);
    // The export's scripts and assets are files, not pages.
    expect(await serve("app://studium/_expo/entry.js?v=1")).toBe(200);
  });

  it("take the query in a build that takes launch switches", async () => {
    expect(await served(true)("app://studium/?saDemo=1")).toBe(200);
  });

  it("serve a file whose name starts with two dots from the export", () => {
    expect(exportFile(join("C:", "app", "web"), "/..notes.js")).toBe(join("C:", "app", "web", "..notes.js"));
  });
});

describe("the window's page", () => {
  it("has developer tools only in a build that takes launch switches", () => {
    expect(windowOptions("preload.cjs").webPreferences?.devTools).toBe(false);
    expect(windowOptions("preload.cjs", true).webPreferences?.devTools).toBe(true);
  });

  it("refuses a redirect off the app's pages and every <webview>, and hands only web links to the browser", () => {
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
    expect(fire("will-attach-webview")).toBe(true);
    expect(fire("will-redirect", "app://studium/termine")).toBe(false);
    expect(fire("will-redirect", "https://evil.example/")).toBe(true);
    expect(fire("will-redirect", "app://studium/?saDemo=1")).toBe(true);
    expect(fire("will-navigate", "https://ovidius.uni-tuebingen.de/")).toBe(true);
    expect(fire("will-navigate", "file:///C:/Windows/win.ini")).toBe(true);
    expect(opened).toEqual(["https://ovidius.uni-tuebingen.de/"]);
  });

  it("hands Windows no link a program could read as more than one argument or as a switch", () => {
    const opened: string[] = [];
    const open = openOutside(async (url) => void opened.push(url));
    for (const url of [
      "https://example.org/a b",
      "https://example.org/\u0000x",
      "https://example.org/\nx",
      "https://user:pass@example.org/",
      "https://",
      "mailto:-oProxyCommand=calc@example.org",
      "mailto:.x@example.org",
      "mailto:a@-b.example",
    ]) {
      expect(open({ url }), JSON.stringify(url)).toEqual({ action: "deny" });
    }
    expect(opened).toEqual([]);
    open({ url: "mailto:a.b-c@example.org" });
    expect(opened).toEqual(["mailto:a.b-c@example.org"]);
  });
});
