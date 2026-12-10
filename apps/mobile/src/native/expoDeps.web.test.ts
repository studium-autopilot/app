import { afterEach, describe, expect, it, vi } from "vitest";

// The web build's dependencies: the harness's scenarios and the finished student from the page's address, and never inside the
// Windows app (D420).
const bridge = vi.hoisted(() => ({ current: null as object | null }));
vi.mock("./desktopBridge", () => ({ desktopBridge: () => bridge.current }));
vi.mock("./desktopDeps", () => ({ createDesktopDeps: (web: unknown) => web }));
vi.mock("../data/webDb", () => ({ openWebDb: async () => undefined }));
vi.mock("./webFiles", () => ({ createWebFiles: () => ({}) }));
vi.mock("./sealing", () => ({ openPlatform: async () => null, sealPlatform: async () => null, sha256Bytes: async () => "" }));
vi.mock("../ui/launchArgs", () => ({ readLaunchArgs: () => ({ demo: true, route: null, date: null, network: null }) }));

const { createExpoDeps } = await import("./expoDeps.web");

const MANIFEST = "https://studium-autopilot.github.io/ecoba-daten/v1/manifest.json";
const SEARCH = "?saDemo=1&saCentral=bundled&saMensa=down&saMail=empty";

function at(search: string): void {
  vi.stubGlobal("window", { location: { search } });
}

describe("the web build's scenarios", () => {
  afterEach(() => {
    bridge.current = null;
    vi.unstubAllGlobals();
  });

  it("come from the page's address in the web harness", async () => {
    at(SEARCH);
    const deps = createExpoDeps();
    expect(deps.demoScenarios).toEqual({ mensa: "down", mail: "empty" });
    expect((await deps.centralGet(MANIFEST)).status).toBe(200);
  });

  it("never reach the Windows app, whatever its address says", async () => {
    at(SEARCH);
    bridge.current = { version: 1 };
    const deps = createExpoDeps();
    expect("demoScenarios" in deps).toBe(false);
    await expect(deps.centralGet(MANIFEST)).rejects.toThrow();
  });
});

describe("the finished student", () => {
  afterEach(() => {
    bridge.current = null;
    vi.unstubAllGlobals();
  });

  it("is the demo's student in the web harness with saStudent=done", () => {
    at("?saDemo=1&saStudent=done");
    expect(createExpoDeps().demoVariant).toMatchObject({ data: "done" });
  });

  it("never reaches the Windows app, whatever its address says", () => {
    for (const search of ["?saDemo=1&saStudent=done", "?saDemo=done", "?saDemo=done&saStudent=done"]) {
      at(search);
      bridge.current = { version: 1 };
      expect(createExpoDeps().demoVariant?.data, search).toBeUndefined();
    }
  });
});
