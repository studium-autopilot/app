/**
 * The student's files after a launch: what a kill cut off is put right before anything checks them, so no file counts as deleted by
 * the student, loads a second time or opens from where it no longer is.
 */
import { existsSync, mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expect, it } from "vitest";
import type { DocumentRow } from "@studium-autopilot/uni";
import { openNodeDb } from "../data/testing/nodeDb";
import { openDocumentStore } from "../data/documentRepo";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { counts, openFolder, stores, student, withFiles } from "./testing/studentFiles";
import { until } from "./testing/until";

/** What a kill left in the database, between two launches. */
async function afterKill(
  env: TestEnvironment,
  change: (store: Awaited<ReturnType<typeof openDocumentStore>>) => Promise<void>,
) {
  await stores.pop()?.close();
  const db = openNodeDb(env.dbPath);
  try {
    await change(await openDocumentStore(db));
  } finally {
    await db.close();
  }
}

it("counts no file as deleted whose newer version was loading when the app was killed and iCloud Drive went off (bug)", async () => {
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
  const [file] = withFiles(store).files();
  await afterKill(env, async (documents) => {
    const row = (await documents.document(file?.id ?? "")) as DocumentRow;
    await documents.putDocument({ ...row, file: "downloading", downloadStartedAt: 1 });
  });
  on = false;

  const again = await student(env, { iCloud });
  await again.actions.account.refresh();
  expect(await counts(env)).toEqual({ deleted: 0, local });
});

it("opens a file from where a move put it that the kill cut off, before any sync, and keeps the move while the folder is gone", async () => {
  const env = createTestEnvironment();
  let there = true;
  const deviceMarker = {
    present: async () => true,
    set: async () => true,
    folder: async () => (there ? "content://tree/A" : null),
  };
  const store = await student(env, { deviceMarker });
  await store.actions.account.refresh();
  const { id, files } = withFiles(store);
  const file = files()[0];
  const from = fileURLToPath(file?.uri ?? "");
  const to = join(from, "..", "Neuer Name.pdf");
  await afterKill(env, async (documents) => {
    const row = (await documents.document(file?.id ?? "")) as DocumentRow;
    const path = from.slice(env.root.length + 1).replaceAll("\\", "/");
    await documents.updateSyncState((state) => ({
      ...state,
      moving: { kind: "document", row: { ...row, name: "Neuer Name.pdf" }, from: path },
    }));
  });
  await until(() => renameSync(from, to));
  const shown = (from: typeof store) =>
    from
      .getSnapshot()
      .documents.folder(id)
      ?.files.find((one) => one.id === file?.id);

  // An SD card that is out: nothing is known of the move yet.
  await until(() => renameSync(join(env.root, "Documents"), join(env.root, "Documents-out")));
  there = false;
  await student(env, { deviceMarker });
  await stores.pop()?.close();
  await until(() => renameSync(join(env.root, "Documents-out"), join(env.root, "Documents")));
  there = true;

  const again = await student(env, { deviceMarker });
  const uri = shown(again)?.uri ?? "";
  expect(uri).toBe(pathToFileURL(to).href);
  expect(existsSync(fileURLToPath(uri))).toBe(true);
  expect((await counts(env)).deleted).toBe(0);
});

it("says that a restored database's files are to be loaded, also when the folder goes right after their check (bug)", async () => {
  const env = createTestEnvironment();
  const answers: (string | null)[] = [];
  let marked = true;
  const deviceMarker = {
    present: async () => marked,
    set: async () => (marked = true),
    folder: async () => (answers.length ? (answers.shift() as string | null) : "content://tree/A"),
  };
  const first = await student(env, { deviceMarker });
  await first.actions.account.refresh();
  await stores.pop()?.close();
  await until(() => renameSync(join(env.root, "Documents"), join(env.root, "Documents-old")));

  // Neither launch (`student`) sees the folder. The opened folder's check does, and a moment later it is gone.
  marked = false;
  answers.push(null, null, "content://tree/A", null);
  const again = await student(env, { deviceMarker });
  const { files } = withFiles(again);
  expect(files().some((file) => file.uri !== null)).toBe(true);
  await openFolder(again);
  expect(answers).toEqual([]);
  expect(files().filter((file) => file.uri !== null)).toEqual([]);
  expect((await counts(env)).deleted).toBe(0);
});
