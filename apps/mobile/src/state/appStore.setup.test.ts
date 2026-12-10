import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { CENTRAL_BASE_URL, type Clock } from "@studium-autopilot/core";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };
const CENTRAL_DIR = fileURLToPath(new URL("../../../../packages/demo/data/central-v1/", import.meta.url));

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** Live mode with the central data served byte for byte from the demo snapshot, quellen.json included. */
function liveStore(env: TestEnvironment, requests: string[]): AppStoreHandle {
  const store = createAppStore({
    ...env.deps(MONDAY),
    centralGet: async (url) => {
      requests.push(url);
      const name = url.slice(CENTRAL_BASE_URL.length).split("?")[0] ?? "";
      return { status: 200, bytes: new Uint8Array(await readFile(join(CENTRAL_DIR, name))) };
    },
  });
  stores.push(store);
  return store;
}

const manifests = (requests: readonly string[]) => requests.filter((url) => url.includes("manifest.json")).length;

describe("the first start", () => {
  it("has the groups for 'Was interessiert dich?' before setup ends", async () => {
    const env = createTestEnvironment();
    const store = liveStore(env, []);
    expect(store.getSnapshot().interests.groups).toEqual([]);
    await store.actions.refresh("central");
    const snap = store.getSnapshot();
    expect(snap.onboarded).toBe(false);
    expect(snap.interests.groups).toHaveLength(23);
    expect(snap.interests.groups.map((g) => g.id)).toEqual(expect.arrayContaining(["fachschaft", "studium-generale"]));
    expect(snap.connections.central.state).toBe("current");
    expect(env.errors).toEqual([]);
  });

  it("runs the full refresh setup asks for after the central fetch, not inside it", async () => {
    const env = createTestEnvironment();
    const requests: string[] = [];
    const store = liveStore(env, requests);
    const setup = store.actions.refresh("central");
    await store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    await setup;
    await until(() => expect(store.getSnapshot().connections.refreshRuns).toHaveLength(2));
    await until(() => expect(store.getSnapshot().connections.refresh.running).toBe(false));
    // Joined, the full refresh would have read the manifest once with the central fetch; it read it again on its own.
    expect(manifests(requests)).toBe(2);
    expect(store.getSnapshot().interests.groups).toHaveLength(23);
    expect(env.errors).toEqual([]);
  });
});
