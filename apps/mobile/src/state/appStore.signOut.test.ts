/**
 * Work begun while a sign-out still talks to ILIAS. The sign-out then clears the documents; whatever wrote its files and rows after
 * that would leave the account's files on the device, with no row above them that a later sync or sign-out could find them by.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { createDemoTransport } from "@studium-autopilot/demo";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

/** Monday 9 November 2026, 10:00 in Berlin. */
let now = Date.UTC(2026, 10, 9, 9, 0);
const clock = { now: () => now };
const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** A signed-in student whose files wait to be loaded, and a sign-out that is held at its first request. */
async function signingOut() {
  const env = createTestEnvironment();
  const setUp = createAppStore({ ...env.deps(clock), autoRefresh: false });
  await setUp.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await setUp.close();
  await env.secrets.set("uni.username", "demo");
  await env.secrets.set("uni.password", "x");
  const deps = env.deps(clock);
  const university = createDemoTransport({ clock, writeFile: (to, bytes) => deps.files.writeBytes(to, bytes) });
  const central = JSON.stringify({ schema: 1, erstellt: "2026-11-09", dateien: {}, pause: false });
  let filesLoad = false;
  let began = () => {};
  const downloading = new Promise<void>((resolve) => (began = resolve));
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let hold: "off" | "next" | "held" = "off";
  const store = createAppStore({
    ...deps,
    autoRefresh: false,
    sleep: async () => undefined,
    centralGet: async () => ({ status: 200, bytes: new TextEncoder().encode(central) }),
    transport: {
      ...university,
      // The work that began meanwhile has a session of its own: the sign-out's end of it doesn't stop the files.
      clearCookies: async () => undefined,
      text: async (request) => {
        if (hold === "next") {
          hold = "held";
          await released;
        }
        return university.text(request);
      },
      download: async (request) => {
        if (!filesLoad) return { status: 404, headers: {}, url: request.url, bytes: 0, sha256: null };
        began();
        await out;
        return university.download(request);
      },
    },
  });
  stores.push(store);
  await store.ready;
  await store.actions.account.refresh();
  now += 2 * 3_600_000;
  filesLoad = true;
  const { documents } = store.getSnapshot();
  const folder = documents.modules
    .flatMap((module) => documents.folder(module.id)?.folders ?? [])
    .find((one) => (documents.folder(one.id)?.files.length ?? 0) > 0);
  const file = documents.folder(folder?.id ?? "")?.files[0];
  if (!folder || !file) throw new Error("fixture: no folder with files");
  hold = "next";
  const out: Promise<void> = store.actions.account.removeUniLogin();
  await until(() => expect(hold).toBe("held"));
  return { env, store, out, release, downloading, folder: folder.id, file: file.id };
}

it.each(["a refresh", "a tapped file", "an opened folder"])(
  "leaves nothing on the device after a sign-out when %s began meanwhile",
  async (work) => {
    const { env, store, out, release, downloading, folder, file } = await signingOut();
    const { account, documents } = store.actions;
    const meanwhile: Promise<unknown> =
      work === "a refresh"
        ? account.refresh()
        : work === "a tapped file"
          ? documents.downloadDocument(file)
          : documents.visitFolders([folder]);
    // Its download comes now, unless it waits for the sign-out.
    await Promise.race([downloading, new Promise((resolve) => setTimeout(resolve, 1500))]);
    release();
    await Promise.all([out, meanwhile]);

    const db = openNodeDb(env.dbPath);
    const rows = await db.get<{ n: number }>("SELECT count(*) AS n FROM doc_document");
    await db.close();
    const root = join(env.root, "Documents");
    const left = existsSync(root)
      ? readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
      : [];
    expect([rows?.n, left.map((entry) => entry.name)]).toEqual([0, []]);
  },
);
