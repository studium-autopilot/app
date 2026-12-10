import type { Clock } from "@studium-autopilot/core";
import { afterEach, describe, expect, it } from "vitest";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

// Friday 20 November 2026, 10:00 in Berlin.
const FRIDAY: Clock = { now: () => Date.UTC(2026, 10, 20, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

describe("the ≡ list's Module row", () => {
  it("starts folded, and opens the way the student left it after a restart", async () => {
    const env = createTestEnvironment();
    const deps = { ...env.deps(FRIDAY), autoRefresh: false };
    const first = createAppStore(deps);
    await first.ready;
    expect(first.getSnapshot().settings.menuModulesOpen).toBe(false);
    await first.actions.setMenuModulesOpen(true);
    expect(first.getSnapshot().settings.menuModulesOpen).toBe(true);
    await first.close();

    const again = createAppStore(deps);
    stores.push(again);
    await again.ready;
    expect(again.getSnapshot().settings.menuModulesOpen).toBe(true);
    await again.actions.setMenuModulesOpen(false);
    expect(again.getSnapshot().settings.menuModulesOpen).toBe(false);
  });
});

describe("the module page's part in one column", () => {
  it("starts on Unterlagen, and opens on the part the student used last after a restart", async () => {
    const env = createTestEnvironment();
    const deps = { ...env.deps(FRIDAY), autoRefresh: false };
    const first = createAppStore(deps);
    await first.ready;
    expect(first.getSnapshot().settings.modulePart).toBe("files");
    await first.actions.setModulePart("overview");
    expect(first.getSnapshot().settings.modulePart).toBe("overview");
    await first.close();

    const again = createAppStore(deps);
    stores.push(again);
    await again.ready;
    expect(again.getSnapshot().settings.modulePart).toBe("overview");
  });
});
