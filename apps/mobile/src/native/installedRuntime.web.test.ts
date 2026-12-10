import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** The web module as a page with `search` in its address, inside the Windows app (its bridge) or not, loads it. */
async function runtimeAt(search: string, bridge = false) {
  vi.resetModules();
  vi.stubGlobal("window", { location: { search }, ...(bridge ? { studiumDesktop: { version: 1 } } : {}) });
  return (await import("./installedRuntime.web")).installedRuntime;
}

describe("the web export's runtime", () => {
  it("is none: the page is no binary", async () => {
    expect((await runtimeAt("?saDemo=1"))()).toEqual({ os: "web", runtime: null });
  });

  it("is the harness's iOS runtime when the address asks for one", async () => {
    expect((await runtimeAt("?saDemo=1&saRuntime=5"))()).toEqual({ os: "ios", runtime: "5" });
  });

  it("is never taken from the address in the Windows app, nor with its screens", async () => {
    expect((await runtimeAt("?saRuntime=4", true))()).toEqual({ os: "web", runtime: null });
    expect((await runtimeAt("?saDemo=1&saDesktop=1&saRuntime=4"))()).toEqual({ os: "web", runtime: null });
  });

  it("keeps the answer from the page's first address, which the router changes later", async () => {
    const location = { search: "?saRuntime=4" };
    vi.resetModules();
    vi.stubGlobal("window", { location });
    const { installedRuntime } = await import("./installedRuntime.web");
    location.search = "";
    expect(installedRuntime()).toEqual({ os: "ios", runtime: "4" });
  });
});
