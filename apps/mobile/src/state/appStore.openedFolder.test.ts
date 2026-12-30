/**
 * A folder opened after the files' place changed while the app was open. The short sync that reads it looks for missing files as
 * every sync does, so it must not run on a place nobody has checked: each file there would count as deleted by the student and
 * never load again by itself.
 */
import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, expect, it } from "vitest";
import { createDemoTransport } from "@studium-autopilot/demo";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

/** Monday 9 November 2026, 10:00 in Berlin. */
const clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** A student (no demo: its documents never change by a visit) whose files are on the device. */
async function student(env: TestEnvironment, more: Partial<Parameters<typeof createAppStore>[0]>) {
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
    transport,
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

/** Opens a folder with files. */
async function openFolder(store: AppStoreHandle) {
  const { documents } = store.getSnapshot();
  const folder = documents.modules
    .flatMap((module) => documents.folder(module.id)?.folders ?? [])
    .find((one) => (documents.folder(one.id)?.files.length ?? 0) > 0);
  if (!folder) throw new Error("fixture: no folder with files");
  await store.actions.documents.visitFolders([folder.id]);
}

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
  await openFolder(store);
  expect((await counts(env)).deleted).toBe(0);
  await store.actions.account.refresh();
  expect(await counts(env)).toEqual({ deleted: 0, local });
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
