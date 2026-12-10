import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MIRROR_MAX_BYTES } from "@studium-autopilot/uni";
import { createWebMirror } from "../native/webMirror";
import { FOREGROUND_PUSH_MS } from "../services/mirror/push";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, demoWithServer, LOGIN, NOON, onServer, pushed } from "./testing/mirrorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

const own: AppStoreHandle[] = [];
afterEach(async () => {
  while (own.length) await own.pop()?.close();
  await closeStores();
});

describe("a push that must stop", () => {
  it("ends when the student switches the mirror off: nothing more goes, not even the manifest", async () => {
    const { store, server } = await demoWithServer("slow");
    await store.actions.enableMirror(LOGIN);
    await vi.waitFor(() => expect(server.requests.some((request) => request.startsWith("PUT studium-autopilot/blobs/"))).toBe(true), { timeout: 10_000 });
    await store.actions.setMirrorOn(false);
    expect(store.getSnapshot().mirror).toMatchObject({ on: false, pushing: false });
    const after = server.requests.length;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    expect(server.requests.length).toBe(after);
    expect(server.requests).not.toContain("PUT studium-autopilot/manifest.json");
  });

  it("names what went up when its time runs out mid-upload, and doesn't call the server unreachable", async () => {
    let now = NOON;
    let armed = false;
    const env = createTestEnvironment();
    const server = createWebMirror("slow");
    const base = env.deps({ now: () => now });
    const store = createAppStore({
      ...base,
      mirror: { fetch: server.fetch, standIn: true },
      // The push hashes its manifest right before its time starts: six seconds of the five minutes are left then, a few uploads'
      // worth at the stand-in's 1.5 s each, so the time runs out during one.
      sha256: (bytes) => {
        if (armed) {
          armed = false;
          now += FOREGROUND_PUSH_MS - 6_000;
        }
        return base.sha256(bytes);
      },
    });
    own.push(store);
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.refresh();
    await pushed(store);
    armed = true;
    await store.actions.enableMirror(LOGIN);
    await pushed(store);
    expect(store.getSnapshot().mirror.problem).toBeNull();
    const { blobs, manifest } = onServer(server);
    expect(blobs.length).toBeGreaterThan(0);
    expect(manifest?.pending).toBeGreaterThan(0);
  });

  it("leaves a file that grew past 50 MB off the server", async () => {
    const { store, server, env } = await demoWithServer();
    await store.actions.enableMirror(LOGIN);
    await pushed(store);
    const [first] = onServer(server).manifest?.files ?? [];
    if (!first) throw new Error("the demo has files");
    writeFileSync(join(env.root, "Documents", first.path), new Uint8Array(MIRROR_MAX_BYTES + 1));
    await store.actions.checkMirror();
    await pushed(store);
    expect([...server.files.values()].every((bytes) => bytes.length <= MIRROR_MAX_BYTES)).toBe(true);
  });
});

describe("the mirror and the demo", () => {
  it("reaches no server of the student's from the demo", async () => {
    const env = createTestEnvironment();
    const server = createWebMirror();
    const store = createAppStore({ ...env.deps({ now: () => NOON }), autoRefresh: false, mirror: { fetch: server.fetch } });
    own.push(store);
    await store.actions.saveUniLogin("demo", "x");
    expect(await store.actions.checkMirrorLogin(LOGIN)).toBe("unreachable");
    expect(await store.actions.enableMirror(LOGIN)).toBe("unreachable");
    expect(await store.actions.deleteMirrorOnServer()).toBe("unreachable");
    expect(server.requests).toEqual([]);
  });

  it("refuses the demo on an app with the student's server set up, or a group followed, which leaving it would wipe", async () => {
    const env = createTestEnvironment();
    const server = createWebMirror();
    const store = createAppStore({ ...env.deps({ now: () => NOON }), autoRefresh: false, mirror: { fetch: server.fetch } });
    own.push(store);
    expect(await store.actions.enableMirror(LOGIN)).toBe("ok");
    expect(await store.actions.saveUniLogin("demo", "x")).toBe("rejected");
    expect(store.getSnapshot().mirror).toMatchObject({ setUp: true });

    const other = createAppStore({ ...createTestEnvironment().deps({ now: () => NOON }), autoRefresh: false });
    own.push(other);
    await other.actions.followGroup("fachschaft", false);
    expect(await other.actions.saveUniLogin("demo", "x")).toBe("rejected");
  });
});
