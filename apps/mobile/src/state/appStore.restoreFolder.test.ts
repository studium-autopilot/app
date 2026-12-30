/**
 * A restore where the files' folder can't be read at the first launch (Android: the picked folder's grant isn't in the backup, so
 * the student picks it again). The new device id comes at that launch all the
 * same, before any sync; the files' check waits for the folder and runs before the first document sync with it, so no file a
 * restore didn't bring back counts as deleted by the student.
 */
import { copyFileSync, existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { openNodeDb } from "../data/testing/nodeDb";
import type { AppFileSystem } from "../native/files";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import type { FileRow, FolderContents } from "./documents";
import type { AppSnapshot } from "./store";
import { until } from "./testing/until";

/** Monday 9 November 2026, 10:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const HOUR = 3_600_000;

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** An Android phone: the marker in app-private storage, the documents in a folder the student grants (`folder`). */
function phone(folder: boolean) {
  const state = { marker: false, folder, tree: "content://tree/A", markerWrites: 0 };
  const deviceMarker = {
    present: async () => state.marker,
    set: async () => {
      state.markerWrites++;
      return (state.marker = true);
    },
    folder: async () => (state.folder ? state.tree : null),
  };
  return { state, deviceMarker };
}

/** Every operation in `Documents/` fails while the folder isn't granted, as the module's does (`ERR_NO_FOLDER`). */
function grantedOnly(files: AppFileSystem, state: { folder: boolean }): AppFileSystem {
  return new Proxy(files, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver) as unknown;
      if (typeof value !== "function" || key === "uri" || key === "setDocumentsRoot") return value;
      return (...args: unknown[]) => {
        if (!state.folder && typeof args[0] === "string" && args[0].startsWith("Documents")) {
          return Promise.reject(Object.assign(new Error("no folder"), { code: "ERR_NO_FOLDER" }));
        }
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
}

function open(env: TestEnvironment, at: number, device: ReturnType<typeof phone>): AppStoreHandle {
  const clock: Clock = { now: () => at };
  const deps = env.deps(clock);
  const store = createAppStore({
    ...deps,
    files: grantedOnly(deps.files, device.state),
    deviceMarker: device.deviceMarker,
    autoRefresh: false,
  });
  stores.push(store);
  return store;
}

async function close(store: AppStoreHandle): Promise<void> {
  await store.close();
  stores.splice(stores.indexOf(store), 1);
}

async function deviceIdOf(env: TestEnvironment): Promise<string> {
  const db = openNodeDb(env.dbPath);
  try {
    const row = await db.get<{ value: string }>("SELECT value FROM device_value WHERE key = 'deviceId'");
    return JSON.parse(row?.value ?? "null") as string;
  } finally {
    await db.close();
  }
}

function localFiles(snapshot: AppSnapshot): FileRow[] {
  const files: FileRow[] = [];
  const visit = (contents: FolderContents | null) => {
    if (!contents) return;
    files.push(...contents.files.filter((file) => file.uri !== null));
    contents.folders.forEach((folder) => visit(snapshot.documents.folder(folder.id)));
  };
  snapshot.documents.modules.forEach((module) => visit(snapshot.documents.folder(module.id)));
  return files;
}

/** The backup's database on a new phone: the file and its log, nothing else (no files, no marker, no folder's grant). */
function restoredOnto(from: TestEnvironment): TestEnvironment {
  const env = createTestEnvironment();
  for (const suffix of ["", "-wal"])
    if (existsSync(from.dbPath + suffix)) copyFileSync(from.dbPath + suffix, env.dbPath + suffix);
  return env;
}

describe("a restored database whose folder the student hasn't picked again", () => {
  it("takes a new id at its first launch, and checks the files only with the folder, before its first document sync", async () => {
    const oldEnv = createTestEnvironment();
    const old = phone(true);
    const first = open(oldEnv, T0, old);
    await first.actions.account.saveUniLogin("demo", "x");
    await first.actions.account.refresh();
    const local = localFiles(first.getSnapshot()).length;
    expect(local).toBeGreaterThan(20);
    expect(old.state.marker).toBe(true);
    await close(first);
    const oldId = await deviceIdOf(oldEnv);

    const env = restoredOnto(oldEnv);
    const restored = phone(false);
    const launched = open(env, T0 + HOUR, restored);
    await launched.ready;
    await close(launched);
    // The new id at the launch without the folder; the marker waits with the files' check, the rows stay as they came.
    const newId = await deviceIdOf(env);
    expect(newId).not.toBe(oldId);
    expect(restored.state).toMatchObject({ marker: false, markerWrites: 0 });

    // The student signed in again (the login was in the Keychain, never in the backup); the next launch, still without the
    // folder, takes no second id.
    for (const key of ["uni.username", "uni.password"]) {
      const value = await oldEnv.secrets.get(key);
      if (value !== null) await env.secrets.set(key, value);
    }
    const again = open(env, T0 + 2 * HOUR, restored);
    await again.ready;
    expect(await deviceIdOf(env)).toBe(newId);
    expect(localFiles(again.getSnapshot())).toHaveLength(local);

    // The student picks the folder, empty on the new phone: the refresh checks the files first, so they download again.
    restored.state.folder = true;
    await again.actions.account.refresh();
    expect(restored.state.marker).toBe(true);
    expect(localFiles(again.getSnapshot())).toHaveLength(local);
    await close(again);
    expect(await deviceIdOf(env)).toBe(newId);
  });
});

describe("another folder picked on a phone whose marker is there", () => {
  it("checks the files before the next document sync: they download again there, none counts as deleted by the student", async () => {
    const env = createTestEnvironment();
    const device = phone(true);
    const store = open(env, T0, device);
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
    const local = localFiles(store.getSnapshot()).length;
    expect(local).toBeGreaterThan(20);
    expect(device.state.marker).toBe(true);

    // The new folder is empty: the files stay in the old one (here: moved out of the way).
    // Windows moves no folder while the search index still reads a file in it.
    await until(() => renameSync(join(env.root, "Documents"), join(env.root, "Documents-A")));
    device.state.tree = "content://tree/B";
    await store.actions.account.refresh();
    const db = openNodeDb(env.dbPath);
    try {
      expect(
        await db.get("SELECT COUNT(*) AS n FROM doc_document WHERE json_extract(data, '$.deletedAt') IS NOT NULL"),
      ).toEqual({ n: 0 });
    } finally {
      await db.close();
    }
    expect(localFiles(store.getSnapshot())).toHaveLength(local);
  });
});
