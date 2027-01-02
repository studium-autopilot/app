/**
 * A folder opened while no refresh runs. The short sync that reads it looks for missing files as every sync does, so it must not
 * run on a place nobody has checked: each file there would count as deleted by the student and never load again by itself. What
 * it finds and loads shows and can be searched as after a refresh, and it shares the files with "Datei hinzufügen" and the moves.
 */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expect, it } from "vitest";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { clock, counts, openFolder, stores, student, time, withFiles } from "./testing/studentFiles";
import { until } from "./testing/until";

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

it("is read to its end also when the student leaves the app", async () => {
  const env = createTestEnvironment();
  const held = new Set<number>();
  let asked = 0;
  let during: number | undefined;
  const backgroundTime = {
    begin: async () => (held.add(++asked), asked),
    end: async (id: number) => void held.delete(id),
    remainingMs: async () => 30_000,
  };
  const store = await student(env, { backgroundTime }, (transport) => ({
    ...transport,
    text: (request) => {
      during = held.size;
      return transport.text(request);
    },
  }));
  await store.actions.account.refresh();
  await until(() => expect(held.size).toBe(0));
  time.now += 2 * 3_600_000;
  during = undefined;
  await openFolder(store);
  expect(during).toBe(1);
  expect(held.size).toBe(0);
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
  time.now += 2 * 3_600_000;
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
  time.now += 3_600_000;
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
  time.now += 3_600_000;
  await openFolder(store);
  expect(await counts(env)).toEqual({ deleted: 0, local });
  await store.actions.account.refresh();
  expect(await counts(env)).toEqual({ deleted: 0, local });
  const { refresh, refreshRuns } = store.getSnapshot().connections;
  // Not "server": the module pages would say that the university doesn't answer.
  expect(refresh.problem).toBe("folder-gone");
  expect(refreshRuns[0]?.failure).toEqual({ step: "documents", error: "FolderGoneError" });

  renameSync(join(env.root, "Documents-out"), join(env.root, "Documents"));
  there = true;
  time.now += 3_600_000;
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
