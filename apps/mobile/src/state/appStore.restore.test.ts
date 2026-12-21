import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import type { FileRow, FolderContents } from "./documents";
import type { AppSnapshot } from "./store";

/** Monday 9 November 2026, 10:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const HOUR = 3_600_000;

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** The native device marker and backup flag as the app sees them; `present` is what the container holds. */
function device() {
  const state = { present: false, excluded: [] as string[] };
  return {
    state,
    deps: {
      deviceMarker: { present: async () => state.present, set: async () => (state.present = true) },
      excludeFromBackup: async (uris: readonly string[]) => void state.excluded.push(...uris),
    },
  };
}

function open(env: TestEnvironment, at: number, extra: ReturnType<typeof device>["deps"]): AppStoreHandle {
  const clock: Clock = { now: () => at };
  const store = createAppStore({ ...env.deps(clock), ...extra, autoRefresh: false });
  stores.push(store);
  return store;
}

async function close(store: AppStoreHandle): Promise<void> {
  await store.close();
  stores.splice(stores.indexOf(store), 1);
}

function allFiles(snapshot: AppSnapshot): FileRow[] {
  const files: FileRow[] = [];
  const visit = (contents: FolderContents | null) => {
    if (!contents) return;
    files.push(...contents.files);
    contents.folders.forEach((folder) => visit(snapshot.documents.folder(folder.id)));
  };
  snapshot.documents.modules.forEach((module) => visit(snapshot.documents.folder(module.id)));
  return files;
}

describe("a fresh or restored container", () => {
  it("excludes files already on disk from backup once, and downloads files a restore lost instead of calling them deleted", async () => {
    const env = createTestEnvironment();
    const phone = device();
    const first = open(env, T0, phone.deps);
    await first.actions.account.saveUniLogin("demo", "x");
    await first.actions.account.refresh();
    const local = allFiles(first.getSnapshot()).filter((file) => file.uri !== null);
    expect(local.length).toBeGreaterThan(20);
    expect(phone.state).toMatchObject({ present: true, excluded: [] });
    await close(first);

    // The first launch of a build with the marker, on an install that already has files: they are excluded now.
    phone.state.present = false;
    const upgraded = open(env, T0 + HOUR, phone.deps);
    await upgraded.ready;
    expect(phone.state.present).toBe(true);
    expect([...phone.state.excluded].sort()).toEqual(local.map((file) => file.uri).sort());
    await close(upgraded);

    // A backup restore: the database comes back, the files and the marker don't.
    rmSync(join(env.root, "Documents"), { recursive: true, force: true });
    phone.state.present = false;
    const restored = open(env, T0 + 2 * HOUR, phone.deps);
    await restored.ready;
    expect(allFiles(restored.getSnapshot()).filter((file) => file.uri !== null)).toEqual([]);
    await restored.actions.account.refresh();
    expect(allFiles(restored.getSnapshot()).filter((file) => file.uri !== null)).toHaveLength(local.length);
  });

  it("says a tap download needs the uni login when a restore brought the rows but not the Keychain", async () => {
    const env = createTestEnvironment();
    const phone = device();
    const first = open(env, T0, phone.deps);
    await first.actions.account.saveUniLogin("demo", "x");
    await first.actions.account.refresh();
    const [file] = allFiles(first.getSnapshot());
    await close(first);

    rmSync(join(env.root, "Documents"), { recursive: true, force: true });
    for (const key of ["uni.username", "uni.password"]) await env.secrets.delete(key);
    phone.state.present = false;
    const restored = open(env, T0 + HOUR, phone.deps);
    await restored.ready;
    expect(await restored.actions.documents.downloadDocument(file?.id ?? "")).toBe("no-login");
  });
});
