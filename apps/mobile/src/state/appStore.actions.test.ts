import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CENTRAL_BASE_URL, CENTRAL_FILE_NAMES, type Clock } from "@studium-autopilot/core";
import type * as Core from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { createCredentials } from "../native/credentials";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

// The PO checks the store asks for. No bundled programme has two POs yet, so one invented answer stands for a PO the final
// study start doesn't allow: Economics held, European Economics is what the start leaves.
const po = vi.hoisted(() => ({ checked: [] as unknown[][] }));
vi.mock("@studium-autopilot/core", async (importOriginal) => {
  const core = await importOriginal<typeof Core>();
  return {
    ...core,
    poForStart: (...args: Parameters<typeof core.poForStart>) => {
      po.checked.push(args.slice(0, 4));
      return args[0] === "msc-economics-po2023" ? "msc-european-economics-po2023" : core.poForStart(...args);
    },
  };
});

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };
const CENTRAL_DIR = fileURLToPath(new URL("../../../../packages/demo/data/central-v1/", import.meta.url));

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function liveStore(env: TestEnvironment, requests: string[] = []): AppStoreHandle {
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

describe("app store actions", () => {
  it("fetches the central data with real checksums, once per run, and only what changed", async () => {
    const env = createTestEnvironment();
    const requests: string[] = [];
    const store = liveStore(env, requests);
    await store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    await Promise.all([store.actions.refresh(), store.actions.refresh()]);
    expect(requests).toHaveLength(1 + CENTRAL_FILE_NAMES.length);
    expect(store.getSnapshot().connections.central.state).toBe("current");
    await store.actions.refresh();
    expect(requests).toHaveLength(2 + CENTRAL_FILE_NAMES.length);
    expect(env.errors).toEqual([]);
  });

  it("completes the first start with the PO held then, checked against the final study start in the same write", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    po.checked = [];
    // An Obsidian link answered the programme while the sign-in ran; the completion's start comes from before it.
    await store.actions.answerFirstStart({ programme: "msc-economics-po2023", track: "economics" });
    await store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    expect(po.checked).toEqual([["msc-economics-po2023", "WS 2025/26", "WS 2025/26", "2026-11-09"]]);
    // The programme the start leaves, and the Variante checked against it in the same write.
    expect(store.getSnapshot().study.profile).toMatchObject({ programme: "msc-european-economics-po2023", studyStart: "WS 2025/26" });
    expect(store.getSnapshot().onboarded).toBe(true);
  });

  it("drops a first start's answer that arrives once the profile is onboarded", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    // An Obsidian answer admitted while the completion ran, queued behind it: it would undo the completion's PO check.
    await store.actions.answerFirstStart({ programme: "msc-economics-po2023", firstName: "Kim" });
    expect(store.getSnapshot().study.profile.programme).toBeUndefined();
    expect(store.getSnapshot().study.profile.firstName).toBeUndefined();
  });

  it("moves the PO stored when a start edit runs, inside its write, not one a screen showed", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    // The programme the row holds by then (as sync brings one); Einstellungen sends the start alone.
    await store.actions.updateProfile({ programme: "msc-economics-po2023" });
    po.checked = [];
    await store.actions.updateProfile({ studyStart: "WS 2024/25" });
    expect(po.checked).toEqual([["msc-economics-po2023", "WS 2025/26", "WS 2024/25", "2026-11-09"]]);
    expect(store.getSnapshot().study.profile).toMatchObject({ programme: "msc-european-economics-po2023", studyStart: "WS 2024/25" });
  });

  it("refuses demo mode on top of real data, and stores nothing when offline", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    await store.actions.addTodo({ text: "Bibliotheksausweis verlängern" });
    expect(await store.actions.saveUniLogin("demo", "x")).toBe("rejected");
    expect(store.getSnapshot().demo).toBe(false);
    expect(await store.actions.saveUniLogin("zxabc01", "secret")).toBe("offline");
    expect(await env.secrets.get("uni.password")).toBeNull();
  });

  it("signs out a login the university rejected", async () => {
    const env = createTestEnvironment();
    await createAppStore({ ...env.deps(MONDAY), autoRefresh: false }).close();
    await createCredentials(env.secrets).save("zxabc01", "changed-elsewhere");
    const store = createAppStore({ ...env.deps(MONDAY), transport: createDemoTransport({ clock: MONDAY }), autoRefresh: false });
    stores.push(store);
    await store.actions.refresh();
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "rejected", stored: true });
    await store.actions.removeUniLogin();
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "none", stored: false });
    expect(await env.secrets.get("uni.password")).toBeNull();
  });

  it("leaves demo mode back to the first start, keeping the student's own files", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.saveUniLogin("demo", "demo");
    await store.actions.refresh();
    const [moduleFolder = ""] = await readdir(join(env.root, "Documents"));
    await writeFile(join(env.root, "Documents", "Lebenslauf.pdf"), "own file");
    await writeFile(join(env.root, "Documents", moduleFolder, "Mitschrift.pdf"), "own notes");
    await store.actions.removeUniLogin();
    expect(store.getSnapshot()).toMatchObject({ onboarded: false, demo: false, todos: [] });
    expect(await env.secrets.get("uni.username")).toBeNull();
    expect((await readdir(join(env.root, "Documents"))).sort()).toEqual(["Lebenslauf.pdf", moduleFolder].sort());
    expect(await readdir(join(env.root, "Documents", moduleFolder))).toEqual(["Mitschrift.pdf"]);
  });
});
