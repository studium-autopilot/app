import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MIRROR_MAX_BYTES } from "@studium-autopilot/uni";
import { createWebMirror } from "../native/webMirror";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { closeStores, demoWithServer, LOGIN, NOON, onServer, pushed } from "./testing/mirrorStore";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

const own: AppStoreHandle[] = [];
afterEach(async () => {
  while (own.length) await own.pop()?.close();
  await closeStores();
});

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

describe("the mirror to the student's own server", () => {
  it("sends nothing before the student switched it on", async () => {
    const { store, server } = await demoWithServer();
    await store.backgroundRefresh();
    expect(server.requests).toEqual([]);
    expect(store.getSnapshot().mirror).toMatchObject({ available: true, setUp: false, on: false });
  });

  it("switches on only after a check that worked, and stores nothing before", async () => {
    const { store, server, env } = await demoWithServer("login");
    expect(await store.actions.mirror.enableMirror({ ...LOGIN, address: "http://dav.example.org/ablage/" })).toBe(
      "address",
    );
    expect(await store.actions.mirror.enableMirror(LOGIN)).toBe("login");
    expect(store.getSnapshot().mirror).toMatchObject({ setUp: false, on: false });
    expect(await env.secrets.get("mirror.password")).toBeNull();
    expect(server.requests).toEqual(["MKCOL studium-autopilot/"]);
  });

  it("uploads every downloaded file as a blob named by its hash, then a manifest of them; the password stays in the Keychain", async () => {
    const { store, server, env } = await demoWithServer();
    expect(await store.actions.mirror.enableMirror(LOGIN)).toBe("ok");
    await pushed(store);
    const { blobs, manifest } = onServer(server);
    expect(manifest?.pending).toBe(0);
    expect(manifest?.files.length).toBeGreaterThan(3);
    expect(blobs).toEqual([...new Set(manifest?.files.map((file) => file.sha256))].sort());
    for (const file of manifest?.files ?? []) {
      const bytes = readFileSync(join(env.root, "Documents", file.path));
      expect(sha(bytes), file.path).toBe(file.sha256);
      expect(server.files.get(`studium-autopilot/blobs/${file.sha256}`)).toEqual(new Uint8Array(bytes));
    }
    // The manifest goes after the blobs it names.
    const order = server.requests.filter((request) => request.startsWith("PUT"));
    expect(order.at(-1)).toBe("PUT studium-autopilot/manifest.json");
    expect(store.getSnapshot().mirror).toMatchObject({
      on: true,
      setUp: true,
      problem: null,
      files: manifest?.files.length,
      total: manifest?.files.length,
    });
    expect(await env.secrets.get("mirror.password")).toBe(LOGIN.password);
    expect(JSON.stringify(store.getSnapshot())).not.toContain(LOGIN.password);
    const deviceValues = readFileSync(env.dbPath);
    expect(deviceValues.includes(Buffer.from(LOGIN.password))).toBe(false);
  });

  it("sends nothing at all when the tree didn't change", async () => {
    const { store, server } = await demoWithServer();
    await store.actions.mirror.enableMirror(LOGIN);
    await pushed(store);
    const before = server.requests.length;
    await store.foreground();
    await pushed(store);
    expect(server.requests.length).toBe(before);
  });

  it("uploads a file the student annotated under its own hash and deletes the blob no file names any more", async () => {
    const { store, server, env, advance } = await demoWithServer();
    await store.actions.mirror.enableMirror(LOGIN);
    await pushed(store);
    const [first, second] = onServer(server).manifest?.files ?? [];
    if (!first || !second) throw new Error("the demo has files");
    appendFileSync(join(env.root, "Documents", first.path), "\n% Notizen");
    rmSync(join(env.root, "Documents", second.path));
    // The next sync finds the deleted file; until then it is only missing.
    advance(3_600_000);
    await store.actions.account.refresh();
    await pushed(store);
    const { blobs, manifest } = onServer(server);
    const annotated = manifest?.files.find((file) => file.path === first.path);
    expect(annotated).toMatchObject({ edited: true });
    expect(annotated?.sha256).not.toBe(first.sha256);
    expect(manifest?.files.some((file) => file.path === second.path)).toBe(false);
    const named = new Set(manifest?.files.map((file) => file.sha256));
    expect(blobs.every((blob) => named.has(blob))).toBe(true);
    expect(blobs).not.toContain(first.sha256);
  });

  it("waits while the server can't be reached and never fails the refresh; then it goes on", async () => {
    const { store, server } = await demoWithServer();
    server.state = "offline";
    expect(await store.actions.mirror.enableMirror(LOGIN)).toBe("unreachable");
    server.state = "up";
    await store.actions.mirror.enableMirror(LOGIN);
    server.state = "offline";
    await pushed(store);
    const refresh = await store.actions.account.refresh();
    await pushed(store);
    expect(refresh).toBeDefined();
    expect(store.getSnapshot().connections.refresh.problem).toBeNull();
    expect(store.getSnapshot().mirror.problem).toBe("unreachable");
    server.state = "up";
    await store.foreground();
    await pushed(store);
    expect(store.getSnapshot().mirror).toMatchObject({ problem: null });
    expect(onServer(server).manifest?.pending).toBe(0);
  });

  it("leaves another device's copy alone until the student takes it over", async () => {
    const { store, server } = await demoWithServer("other-device");
    expect(await store.actions.mirror.enableMirror(LOGIN)).toBe("other-device");
    await pushed(store);
    expect(store.getSnapshot().mirror.problem).toBe("other-device");
    expect(onServer(server)).toMatchObject({ blobs: [], manifest: { writer: "anderes-geraet" } });
    // The other device's file, which this one doesn't have.
    const theirs = "f".repeat(64);
    server.files.set(`studium-autopilot/blobs/${theirs}`, new Uint8Array([1]));
    server.files.set(
      "studium-autopilot/manifest.json",
      new TextEncoder().encode(
        `{"format":1,"writer":"anderes-geraet","pending":0,"files":[{"path":"S100/Notizen.pdf","sha256":"${theirs}","size":1,"iliasId":"9","edited":true}]}`,
      ),
    );
    await store.actions.mirror.takeOverMirror();
    await pushed(store);
    expect(onServer(server).manifest?.writer).not.toBe("anderes-geraet");
    expect(onServer(server).blobs).toContain(theirs);
    expect(onServer(server).manifest?.files.map((file) => file.path)).toContain("S100/Notizen.pdf");
    expect(store.getSnapshot().mirror.problem).toBeNull();
  });

  it("stops pushing when switched off, and „Auf dem Server löschen“ deletes studium-autopilot/ there", async () => {
    const { store, server } = await demoWithServer();
    await store.actions.mirror.enableMirror(LOGIN);
    await pushed(store);
    await store.actions.mirror.setMirrorOn(false);
    const before = server.requests.length;
    await store.backgroundRefresh();
    expect(server.requests.length).toBe(before);
    expect(await store.actions.mirror.deleteMirrorOnServer()).toBe("deleted");
    expect([...server.files.keys()]).toEqual([]);
    await store.actions.mirror.forgetMirror();
    expect(store.getSnapshot().mirror).toMatchObject({ setUp: false, address: null });
  });

  it("leaves a file past 50 MB off the server and reaches no server from demo mode", async () => {
    const { store, server, env } = await demoWithServer();
    await store.actions.mirror.enableMirror(LOGIN);
    await pushed(store);
    const [first] = onServer(server).manifest?.files ?? [];
    if (!first) throw new Error("the demo has files");
    writeFileSync(join(env.root, "Documents", first.path), new Uint8Array(MIRROR_MAX_BYTES + 1));
    await store.actions.mirror.checkMirror();
    await pushed(store);
    expect([...server.files.values()].every((bytes) => bytes.length <= MIRROR_MAX_BYTES)).toBe(true);
    const sent = server.requests.length;
    await store.actions.account.refresh();
    await pushed(store);
    expect(server.requests).toHaveLength(sent);

    const demoEnv = createTestEnvironment();
    const demoServer = createWebMirror();
    const demoStore = createAppStore({
      ...demoEnv.deps({ now: () => NOON }),
      autoRefresh: false,
      mirror: { fetch: demoServer.fetch },
    });
    own.push(demoStore);
    await demoStore.actions.account.saveUniLogin("demo", "x");
    expect(await demoStore.actions.mirror.enableMirror(LOGIN)).toBe("unreachable");
    expect(demoServer.requests).toEqual([]);
  });
});
