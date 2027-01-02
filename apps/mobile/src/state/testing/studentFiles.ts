/** Test support, imported only by tests: a student whose files are on the device, and what the database says of them. */
import { afterEach } from "vitest";
import { createDemoTransport } from "@studium-autopilot/demo";
import type { Transport } from "@studium-autopilot/uni";
import { openNodeDb } from "../../data/testing/nodeDb";
import type { TestEnvironment } from "../../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../appStore";

/** Monday 9 November 2026, 10:00 in Berlin. */
const START = Date.UTC(2026, 10, 9, 9, 0);
export const time = { now: START };
export const clock = { now: () => time.now };

/** The open stores, the newest last; a test that restarts the app closes the last one. */
export const stores: AppStoreHandle[] = [];
afterEach(async () => {
  time.now = START;
  while (stores.length) await stores.pop()?.close();
});

/** A student (no demo: its documents never change by a visit) whose files are on the device. */
export async function student(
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

export async function counts(env: TestEnvironment) {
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
export function withFiles(store: AppStoreHandle) {
  const { documents } = store.getSnapshot();
  const folder = documents.modules
    .flatMap((module) => documents.folder(module.id)?.folders ?? [])
    .find((one) => (documents.folder(one.id)?.files.length ?? 0) > 0);
  if (!folder) throw new Error("fixture: no folder with files");
  return { id: folder.id, files: () => store.getSnapshot().documents.folder(folder.id)?.files ?? [] };
}

export const openFolder = (store: AppStoreHandle) => store.actions.documents.visitFolders([withFiles(store).id]);
