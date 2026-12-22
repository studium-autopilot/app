import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { createCredentials } from "../native/credentials";
import type { ICloudDrive } from "../native/documentFiles";
import { evict } from "../native/testing/nodeFiles";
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

/** iCloud Drive as the app sees it: a folder per account, off while `account` is null, `full` for a full iCloud storage. */
function cloudDrive(env: TestEnvironment) {
  const state = { account: "a" as string | null, full: false };
  const folderOf = (account: string) => join(env.root, `iCloud ${account}`, "Documents");
  const drive: ICloudDrive = {
    folder: async () => {
      if (state.account === null) return null;
      mkdirSync(folderOf(state.account), { recursive: true });
      return { uri: pathToFileURL(folderOf(state.account)).href, account: state.account };
    },
    listed: async () => true,
    uploadProblem: async () => (state.full ? "quota" : null),
  };
  return { state, drive, folderOf };
}

function open(env: TestEnvironment, at: number, iCloud: ICloudDrive): AppStoreHandle {
  const clock: Clock = { now: () => at };
  const store = createAppStore({ ...env.deps(clock), iCloud, autoRefresh: false });
  stores.push(store);
  return store;
}

async function close(store: AppStoreHandle): Promise<void> {
  await store.close();
  stores.splice(stores.indexOf(store), 1);
}

/** Files under `dir` (relative, sorted); hidden entries such as iCloud placeholders are left out. */
function filesUnder(dir: string, prefix = ""): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => !entry.name.startsWith("."))
    .flatMap((entry) =>
      entry.isDirectory() ? filesUnder(join(dir, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
    )
    .sort();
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

const fileAt = (snapshot: AppSnapshot, full: string) =>
  localFiles(snapshot).find((file) => fileURLToPath(file.uri ?? "") === full);

/** Demo mode with its documents in iCloud Drive from the start. */
async function demoInICloud(env: TestEnvironment, cloud: ReturnType<typeof cloudDrive>): Promise<AppStoreHandle> {
  const store = open(env, T0, cloud.drive);
  await store.actions.settings.setDocumentStorage("icloud");
  await store.actions.account.saveUniLogin("demo", "x");
  await store.actions.account.refresh();
  return store;
}

describe("where the documents live", () => {
  it("moves every file to iCloud Drive and back, with the student's own files and edits, and downloads nothing again", async () => {
    const env = createTestEnvironment();
    const cloud = cloudDrive(env);
    const store = open(env, T0, cloud.drive);
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
    const device = join(env.root, "Documents");
    const downloaded = filesUnder(device);
    expect(downloaded.length).toBeGreaterThan(20);
    const edited = downloaded[0] ?? "";
    writeFileSync(join(device, edited), "annotated");
    writeFileSync(join(device, "Lebenslauf.pdf"), "own file");
    const everything = [...downloaded, "Lebenslauf.pdf"].sort();
    const shown = localFiles(store.getSnapshot()).length;

    await store.actions.settings.setDocumentStorage("icloud");
    const inCloud = cloud.folderOf("a");
    expect(store.getSnapshot().settings.documentStorage).toEqual({
      chosen: "icloud",
      active: "icloud",
      moving: false,
      problem: null,
    });
    expect(filesUnder(device)).toEqual([]);
    expect(filesUnder(inCloud)).toEqual(everything);
    expect(readFileSync(join(inCloud, edited), "utf8")).toBe("annotated");
    const rows = localFiles(store.getSnapshot());
    expect(rows).toHaveLength(shown);
    expect(rows.every((file) => fileURLToPath(file.uri ?? "").startsWith(inCloud))).toBe(true);

    await store.actions.account.refresh();
    expect(store.getSnapshot().connections.refreshRuns[0]?.downloads).toBe(0);
    expect(localFiles(store.getSnapshot())).toHaveLength(shown);

    await store.actions.settings.setDocumentStorage("device");
    expect(store.getSnapshot().settings.documentStorage).toEqual({
      chosen: "device",
      active: "device",
      moving: false,
      problem: null,
    });
    expect(filesUnder(inCloud)).toEqual([]);
    expect(filesUnder(device)).toEqual(everything);
    expect(readFileSync(join(device, edited), "utf8")).toBe("annotated");
    expect(localFiles(store.getSnapshot())).toHaveLength(shown);
  });

  it("downloads files iOS evicted from iCloud Drive before they open or move, and the sync waits while they can't", async () => {
    const env = createTestEnvironment();
    const cloud = cloudDrive(env);
    const store = await demoInICloud(env, cloud);
    const inCloud = cloud.folderOf("a");
    const [opened = "", stuck = ""] = filesUnder(inCloud);
    const all = filesUnder(inCloud);

    await evict(join(inCloud, opened));
    expect(filesUnder(inCloud)).not.toContain(opened);
    expect(
      await store.actions.documents.prepareFile(fileAt(store.getSnapshot(), join(inCloud, opened))?.id ?? ""),
    ).toBe("ready");
    expect(filesUnder(inCloud)).toEqual(all);

    const stuckId = fileAt(store.getSnapshot(), join(inCloud, stuck))?.id ?? "";
    await evict(join(inCloud, stuck));
    env.cloud.reachable = false;
    expect(await store.actions.documents.prepareFile(stuckId)).toBe("pending");
    await store.actions.settings.setDocumentStorage("device");
    expect(store.getSnapshot().settings.documentStorage).toMatchObject({
      chosen: "device",
      active: "icloud",
      moving: true,
    });
    expect(await store.actions.documents.downloadDocument(stuckId)).toBe("busy");
    await store.actions.account.refresh();
    expect(store.getSnapshot().connections.refreshRuns[0]?.downloads).toBe(0);

    env.cloud.reachable = true;
    await store.foreground();
    expect(store.getSnapshot().settings.documentStorage).toEqual({
      chosen: "device",
      active: "device",
      moving: false,
      problem: null,
    });
    expect(filesUnder(join(env.root, "Documents"))).toEqual(all);
    expect(filesUnder(inCloud)).toEqual([]);
  });

  it("brings back what a move the student turned back had moved, and ends the move", async () => {
    const env = createTestEnvironment();
    const cloud = cloudDrive(env);
    const store = await demoInICloud(env, cloud);
    const inCloud = cloud.folderOf("a");
    const all = filesUnder(inCloud);
    const stuck = all[1] ?? "";
    await evict(join(inCloud, stuck));
    env.cloud.reachable = false;
    await store.actions.settings.setDocumentStorage("device");
    expect(store.getSnapshot().settings.documentStorage).toMatchObject({
      chosen: "device",
      active: "icloud",
      moving: true,
    });
    expect(filesUnder(join(env.root, "Documents")).length).toBeGreaterThan(0);

    env.cloud.reachable = true;
    await store.actions.settings.setDocumentStorage("icloud");
    expect(store.getSnapshot().settings.documentStorage).toEqual({
      chosen: "icloud",
      active: "icloud",
      moving: false,
      problem: null,
    });
    expect(filesUnder(join(env.root, "Documents"))).toEqual([]);
    expect(filesUnder(inCloud)).toEqual(all.filter((path) => path !== stuck));
  });

  it("takes over on the device while iCloud Drive is off, and merges back into iCloud Drive without second copies", async () => {
    const env = createTestEnvironment();
    const cloud = cloudDrive(env);
    const first = await demoInICloud(env, cloud);
    const inCloud = cloud.folderOf("a");
    const before = filesUnder(inCloud);
    await close(first);

    cloud.state.account = null;
    const store = open(env, T0 + HOUR, cloud.drive);
    await store.ready;
    expect(store.getSnapshot().settings.documentStorage).toEqual({
      chosen: "icloud",
      active: "device",
      moving: false,
      problem: "icloud-off",
    });
    expect(localFiles(store.getSnapshot())).toEqual([]);
    await store.actions.account.refresh();
    expect(filesUnder(join(env.root, "Documents"))).toEqual(before);

    cloud.state.account = "a";
    await store.foreground();
    expect(store.getSnapshot().settings.documentStorage).toEqual({
      chosen: "icloud",
      active: "icloud",
      moving: false,
      problem: null,
    });
    expect(filesUnder(join(env.root, "Documents"))).toEqual([]);
    expect(filesUnder(inCloud)).toEqual(before);

    cloud.state.full = true;
    await store.foreground();
    expect(store.getSnapshot().settings.documentStorage.problem).toBe("icloud-full");
  });

  it("downloads the files again into another iCloud account's folder", async () => {
    const env = createTestEnvironment();
    const cloud = cloudDrive(env);
    const first = await demoInICloud(env, cloud);
    const before = filesUnder(cloud.folderOf("a"));
    await close(first);

    cloud.state.account = "b";
    const store = open(env, T0 + HOUR, cloud.drive);
    await store.ready;
    expect(store.getSnapshot().settings.documentStorage).toMatchObject({ active: "icloud", problem: null });
    await store.actions.account.refresh();
    expect(filesUnder(cloud.folderOf("b"))).toEqual(before);
    expect(filesUnder(cloud.folderOf("a"))).toEqual(before);
  });

  it("leaves the files in iCloud Drive when the student signs out, and takes them over at the next sign-in", async () => {
    const env = createTestEnvironment();
    const cloud = cloudDrive(env);
    // A store opened once first: a fresh install clears the Keychain, as iOS keeps it across a reinstall.
    await createAppStore({ ...env.deps({ now: () => T0 }), autoRefresh: false }).close();
    const clock: Clock = { now: () => T0 };
    const deps = env.deps(clock);
    await createCredentials(env.secrets).save("demo", "x");
    const live = () =>
      createDemoTransport({ clock, writeFile: (destination, bytes) => deps.files.writeBytes(destination, bytes) });
    const store = createAppStore({ ...deps, iCloud: cloud.drive, transport: live(), autoRefresh: false });
    stores.push(store);
    await store.actions.settings.setDocumentStorage("icloud");
    await store.actions.account.refresh();
    const inCloud = cloud.folderOf("a");
    const before = filesUnder(inCloud);
    expect(before.length).toBeGreaterThan(20);

    await store.actions.account.removeUniLogin();
    expect(store.getSnapshot().documents.modules).toEqual([]);
    expect(filesUnder(inCloud)).toEqual(before);

    // Signed in again (the fake IdP takes the demo user name outside demo mode too): every file is found in place.
    await close(store);
    await createCredentials(env.secrets).save("demo", "x");
    const again = createAppStore({ ...env.deps(clock), iCloud: cloud.drive, transport: live(), autoRefresh: false });
    stores.push(again);
    await again.actions.account.refresh();
    expect(filesUnder(inCloud)).toEqual(before);
    expect(localFiles(again.getSnapshot())).toHaveLength(before.length);
  });
});
