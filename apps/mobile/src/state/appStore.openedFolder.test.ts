/**
 * A folder opened while no refresh runs. The short sync that reads it looks for missing files as every sync does, so it must not
 * run on a place nobody has checked: each file there would count as deleted by the student and never load again by itself. What
 * it finds and loads shows and can be searched as after a refresh, and it shares the files with "Datei hinzufügen" and the moves.
 */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, expect, it } from "vitest";
import { createDemoTransport } from "@studium-autopilot/demo";
import type { Transport } from "@studium-autopilot/uni";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

/** Monday 9 November 2026, 10:00 in Berlin. */
const START = Date.UTC(2026, 10, 9, 9, 0);
let now = START;
const clock = { now: () => now };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  now = START;
  while (stores.length) await stores.pop()?.close();
});

/** A student (no demo: its documents never change by a visit) whose files are on the device. */
async function student(
  env: TestEnvironment,
  more: Partial<Parameters<typeof createAppStore>[0]> = {},
  through: (transport: Transport) => Transport = (transport) => transport,
) {
  const setUp = createAppStore({ ...env.deps(clock), ...more, autoRefresh: false });
  await setUp.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await setUp.close();
  await env.secrets.set("uni.username", "demo");
  await env.secrets.set("uni.password", "x");
  const deps = env.deps(clock);
  const transport = createDemoTransport({
    clock,
    writeFile: (destination, bytes) => deps.files.writeBytes(destination, bytes),
  });
  const central = JSON.stringify({ schema: 1, erstellt: "2026-11-09", dateien: {}, pause: false });
  const store = createAppStore({
    ...deps,
    ...more,
    autoRefresh: false,
    sleep: async () => undefined,
    transport: through(transport),
    // With a problem in the last refresh an opened folder asks nothing.
    centralGet: async () => ({ status: 200, bytes: new TextEncoder().encode(central) }),
  });
  stores.push(store);
  await store.ready;
  return store;
}

async function counts(env: TestEnvironment) {
  const db = openNodeDb(env.dbPath);
  const n = async (where: string) =>
    (await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM doc_document WHERE json_extract(data, '$.${where}`))?.n;
  try {
    return { deleted: await n("deletedAt') IS NOT NULL"), local: (await n("file') = 'local'")) ?? 0 };
  } finally {
    await db.close();
  }
}

/** The folder `openFolder` opens, one with files. */
function withFiles(store: AppStoreHandle) {
  const { documents } = store.getSnapshot();
  const folder = documents.modules
    .flatMap((module) => documents.folder(module.id)?.folders ?? [])
    .find((one) => (documents.folder(one.id)?.files.length ?? 0) > 0);
  if (!folder) throw new Error("fixture: no folder with files");
  return { id: folder.id, files: () => store.getSnapshot().documents.folder(folder.id)?.files ?? [] };
}

const openFolder = (store: AppStoreHandle) => store.actions.documents.visitFolders([withFiles(store).id]);

/** iCloud Drive as a folder of the test's; `listed`: runs once a move there has begun, which waits for it. */
function iCloudIn(env: TestEnvironment, listed: () => Promise<void>) {
  const cloud = join(env.root, "iCloud", "Documents");
  return {
    folder: async () => {
      mkdirSync(cloud, { recursive: true });
      return { uri: pathToFileURL(cloud).href, account: "a" };
    },
    listed: async () => {
      await listed();
      return true;
    },
    uploadProblem: async () => null,
  };
}

it("shows a file deleted in the Files app as one to load, also in a folder read just now", async () => {
  const env = createTestEnvironment();
  const store = await student(env);
  await store.actions.account.refresh();
  const { files } = withFiles(store);
  const uri = files()[0]?.uri ?? "";
  // Windows deletes no file while the search index still reads it.
  await until(() => rmSync(fileURLToPath(uri)));
  await openFolder(store);
  expect(files()[0]?.uri).toBeNull();
});

it("makes a file it loaded searchable by its text", async () => {
  const env = createTestEnvironment();
  let filesLoad = false;
  const store = await student(env, {}, (transport) => ({
    ...transport,
    download: (request) =>
      filesLoad
        ? transport.download(request)
        : Promise.resolve({ status: 404, headers: {}, url: request.url, bytes: 0, sha256: null }),
  }));
  await store.actions.account.refresh();
  filesLoad = true;
  now += 2 * 3_600_000;
  const found = async (word: string) => {
    const result = await store.actions.documents.searchDocuments(word);
    return result.kind === "ok" ? result.unindexed : null;
  };
  await until(async () => expect(await found("Vorlesung")).toBe(0));
  await openFolder(store);
  expect(
    withFiles(store)
      .files()
      .some((file) => file.uri !== null),
  ).toBe(true);
  await until(async () => expect(await found("Vorlesung")).toBe(0));
}, 30_000);

it("lets no move to iCloud Drive begin while added files are being written, also one asked for while they waited", async () => {
  const env = createTestEnvironment();
  let writing = false;
  let overlapped = false;
  let hold: Promise<void> | null = null;
  let held = false;
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const { files } = env.deps(clock);
  const addFile: typeof files.addFile = async (uri, path) => {
    writing = true;
    await wait(300);
    await files.addFile(uri, path);
    writing = false;
  };
  const store = await student(
    env,
    {
      files: { ...files, addFile },
      iCloud: iCloudIn(env, async () => {
        overlapped ||= writing;
        await wait(100);
        overlapped ||= writing;
      }),
    },
    (transport) => ({
      ...transport,
      text: async (request) => {
        held = hold !== null;
        await hold;
        return transport.text(request);
      },
    }),
  );
  await store.actions.account.refresh();
  const code = store.getSnapshot().documents.modules.find((module) => module.moduleCode)?.moduleCode ?? "";

  let release = () => {};
  hold = new Promise((resolve) => (release = resolve));
  now += 3_600_000;
  // The opened folder's page is on its way when the student adds a file, and a refresh begins while that waits for its turn.
  const opening = openFolder(store);
  await until(() => expect(held).toBe(true));
  const scan = join(env.root, "Scan.pdf");
  writeFileSync(scan, "Scan");
  const adding = store.actions.documents.addOwnFiles(code, [{ uri: pathToFileURL(scan).href, name: "Scan.pdf" }]);
  await wait(50);
  const choosing = store.actions.settings.setDocumentStorage("icloud");
  const refreshing = store.actions.account.refresh();
  release();
  await Promise.all([opening, adding, choosing, refreshing]);
  expect(overlapped).toBe(false);
  expect(await adding).toMatchObject({ kind: "done", failed: 0 });
  const [own] = await store.actions.documents.ownFiles(code);
  expect(own?.uri?.includes("/iCloud/")).toBe(true);
  expect(existsSync(fileURLToPath(own?.uri ?? ""))).toBe(true);
});

it("counts no file as deleted when the student picked another folder on Android and then opens one", async () => {
  const env = createTestEnvironment();
  let tree = "content://tree/A";
  let marked = false;
  const deviceMarker = { present: async () => marked, set: async () => (marked = true), folder: async () => tree };
  const store = await student(env, { deviceMarker });
  await store.actions.account.refresh();
  const { local } = await counts(env);
  expect(local).toBeGreaterThan(20);

  // Windows moves no folder while the search index still reads a file in it.
  await until(() => renameSync(join(env.root, "Documents"), join(env.root, "Documents-A")));
  tree = "content://tree/B";
  const { files } = withFiles(store);
  expect(files().some((file) => file.uri !== null)).toBe(true);
  await openFolder(store);
  expect((await counts(env)).deleted).toBe(0);
  // Read just now, the folder is not read again; its rows still say at once that the files are to be loaded.
  expect(files().filter((file) => file.uri !== null)).toEqual([]);
  await store.actions.account.refresh();
  expect(await counts(env)).toEqual({ deleted: 0, local });
});

it("names the files in their new folder as soon as the Windows app's folder moved, without a refresh", async () => {
  const env = createTestEnvironment();
  let folder = "file:///C:/Alt#0";
  let moved = () => undefined as void;
  const { files } = env.deps(clock);
  const store = await student(env, {
    files: { ...files, uri: (path) => `${folder}/${path}` },
    deviceMarker: { present: async () => true, set: async () => true, folder: async () => folder },
    onFolderChange: (listener) => void (moved = listener),
  });
  await store.actions.account.refresh();
  const { local } = await counts(env);
  const shown = withFiles(store);
  expect(shown.files().some((file) => file.uri?.startsWith("file:///C:/Alt"))).toBe(true);

  folder = "file:///D:/Neu#1";
  moved();
  await until(() => expect(shown.files().filter((file) => file.uri?.startsWith("file:///C:/Alt"))).toEqual([]));
  expect(shown.files().some((file) => file.uri?.startsWith("file:///D:/Neu"))).toBe(true);
  expect(await counts(env)).toEqual({ deleted: 0, local });
});

it("signs out while the folder can't be reached, and leaves the files in it alone", async () => {
  const env = createTestEnvironment();
  let there = true;
  const folder = async () => (there ? "file:///D:/Uni#1" : null);
  const { files } = env.deps(clock);
  // As the Windows app's main process answers for a drive that is gone.
  const size = (path: string) =>
    there || path.startsWith("tmp/") ? files.size(path) : Promise.reject(new Error("gone"));
  const store = await student(env, {
    files: { ...files, size },
    deviceMarker: { present: async () => true, set: async () => true, folder },
  });
  await store.actions.account.refresh();
  await until(() => renameSync(join(env.root, "Documents"), join(env.root, "Documents-out")));
  there = false;
  await store.actions.account.removeUniLogin();
  expect((await counts(env)).local).toBe(0);
  expect(existsSync(join(env.root, "Documents-out"))).toBe(true);
});

it("counts no file as deleted while Android can't read the folder (an SD card taken out), and says so in a refresh", async () => {
  const env = createTestEnvironment();
  let there = true;
  const folder = async () => (there ? "content://tree/A" : null);
  const store = await student(env, { deviceMarker: { present: async () => true, set: async () => true, folder } });
  await store.actions.account.refresh();
  const { local } = await counts(env);
  expect(local).toBeGreaterThan(20);

  await until(() => renameSync(join(env.root, "Documents"), join(env.root, "Documents-out")));
  there = false;
  now += 3_600_000;
  await openFolder(store);
  expect(await counts(env)).toEqual({ deleted: 0, local });
  await store.actions.account.refresh();
  expect(await counts(env)).toEqual({ deleted: 0, local });
  const { refresh, refreshRuns } = store.getSnapshot().connections;
  expect(refresh.problem).not.toBeNull();
  expect(refreshRuns[0]?.failure).toEqual({ step: "documents", error: "FolderGoneError" });

  renameSync(join(env.root, "Documents-out"), join(env.root, "Documents"));
  there = true;
  now += 3_600_000;
  await store.actions.account.refresh();
  expect(await counts(env)).toEqual({ deleted: 0, local });
  expect(store.getSnapshot().connections.refresh.problem).toBeNull();
});

it("reads no opened folder of a restored database before its files were checked, also when the folder is back a moment later", async () => {
  const env = createTestEnvironment();
  const answers: (string | null)[] = [];
  const marker = { there: true };
  const deviceMarker = {
    present: async () => marker.there,
    set: async () => (marker.there = true),
    folder: async () => (answers.length ? (answers.shift() as string | null) : "content://tree/A"),
  };
  const first = await student(env, { deviceMarker });
  await first.actions.account.refresh();
  const { local } = await counts(env);
  await stores.pop()?.close();
  await until(() => renameSync(join(env.root, "Documents"), join(env.root, "Documents-old")));

  // Both launches (`student`) and the opened folder's own check don't see the folder; the question right after would.
  marker.there = false;
  answers.push(null, null, null);
  const again = await student(env, { deviceMarker });
  await openFolder(again);
  expect(answers).toEqual([]);
  expect(await counts(env)).toEqual({ deleted: 0, local });
  await openFolder(again);
  expect((await counts(env)).deleted).toBe(0);
  expect(marker.there).toBe(true);
  // Checked now: the rows say that the files are to be loaded.
  expect(
    withFiles(again)
      .files()
      .filter((file) => file.uri !== null),
  ).toEqual([]);
});

it("leaves the files alone when iCloud Drive was switched off while the app is open, until the next refresh", async () => {
  const env = createTestEnvironment();
  const cloud = join(env.root, "iCloud", "Documents");
  let on = true;
  const iCloud = {
    folder: async () => {
      if (!on) return null;
      mkdirSync(cloud, { recursive: true });
      return { uri: pathToFileURL(cloud).href, account: "a" };
    },
    listed: async () => true,
    uploadProblem: async () => null,
  };
  const store = await student(env, { iCloud });
  await store.actions.settings.setDocumentStorage("icloud");
  await store.actions.account.refresh();
  const { local } = await counts(env);
  expect(local).toBeGreaterThan(20);

  await until(() => renameSync(join(env.root, "iCloud"), join(env.root, "iCloud-off")));
  on = false;
  await openFolder(store);
  expect(await counts(env)).toEqual({ deleted: 0, local });
  await store.actions.account.refresh();
  expect(await counts(env)).toEqual({ deleted: 0, local });
});
