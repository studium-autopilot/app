/**
 * Work that meets a sign-out: begun while it still talks to ILIAS, or running when the student taps "Abmelden". The sign-out clears
 * the documents; whatever wrote its files and rows after that would leave the account's files on the device, with no row above them
 * that a later sync or sign-out could find them by.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { createDemoTransport } from "@studium-autopilot/demo";
import type { TransportRequest } from "@studium-autopilot/uni";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

/** Monday 9 November 2026, 10:00 in Berlin. */
let now = Date.UTC(2026, 10, 9, 9, 0);
const clock = { now: () => now };
const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

const WORKS = ["a refresh", "a tapped file", "an opened folder"];

interface Before {
  page(request: TransportRequest): Promise<void>;
  file(to: string, request: TransportRequest): Promise<void>;
}

/** A signed-in student whose files wait to be loaded; `before` holds their requests up. */
async function student(before: Before) {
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
  const cleared: string[] = [];
  const store = createAppStore({
    ...deps,
    sleep: async () => undefined,
    centralGet: async () => ({ status: 200, bytes: new TextEncoder().encode(central) }),
    transport: {
      // The work that began meanwhile has a session of its own: the sign-out's end of it doesn't stop the files.
      clearCookies: async (hosts) => void cleared.push(...hosts),
      text: async (request) => {
        await before.page(request);
        return university.text(request);
      },
      download: async (request) => {
        if (!filesLoad) return { status: 404, headers: {}, url: request.url, bytes: 0, sha256: null };
        await before.file(request.destination, request);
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
  const { account, documents: actions } = store.actions;
  const begin = (work: string): Promise<unknown> =>
    work === "a refresh"
      ? account.refresh()
      : work === "a tapped file"
        ? actions.downloadDocument(file.id)
        : actions.visitFolders([folder.id]);
  return { env, store, begin, cleared };
}

/** The documents the database knows, and the files of the account, finished or not. */
async function left(env: TestEnvironment) {
  const db = openNodeDb(env.dbPath);
  const rows = await db.get<{ n: number }>("SELECT count(*) AS n FROM doc_document");
  await db.close();
  const files = ["Documents", "tmp"]
    .map((name) => join(env.root, name))
    .flatMap((root) => (existsSync(root) ? readdirSync(root, { recursive: true, withFileTypes: true }) : []))
    .filter((entry) => entry.isFile());
  return [rows?.n, files.map((entry) => entry.name)];
}

it.each(WORKS)("leaves nothing on the device after a sign-out when %s began meanwhile", async (work) => {
  let began = () => {};
  const downloading = new Promise<void>((resolve) => (began = resolve));
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let hold: "off" | "next" | "held" = "off";
  let out: Promise<void> = Promise.resolve();
  const { env, store, begin } = await student({
    page: async () => {
      if (hold !== "next") return;
      hold = "held";
      await released;
    },
    file: async () => {
      began();
      await out;
    },
  });
  hold = "next";
  out = store.actions.account.removeUniLogin();
  await until(() => expect(hold).toBe("held"));
  const meanwhile = begin(work);
  // Its download comes now, unless it waits for the sign-out.
  await Promise.race([downloading, new Promise((resolve) => setTimeout(resolve, 1500))]);
  release();
  await Promise.all([out, meanwhile]);
  expect(await left(env)).toEqual([0, []]);
});

it.each(WORKS)("stops %s that runs, its half file too, and then signs out without a login", async (work) => {
  const files: string[] = [];
  const posts: string[] = [];
  const { env, store, begin } = await student({
    page: async (request) => void (request.method === "POST" && posts.push(new URL(request.url).host)),
    // A file so large that it would still load long after the tap.
    file: async (to, request) => {
      await env.deps(clock).files.writeBytes(to, new Uint8Array(9));
      files.push(to);
      await new Promise((_, fail) => request.signal?.addEventListener("abort", () => fail(new Error("stopped"))));
    },
  });
  const running = begin(work);
  await until(() => expect(files).not.toEqual([]));
  posts.length = 0;
  const asked = files.length;
  await Promise.all([store.actions.account.removeUniLogin(), running]);
  expect([files.length, posts]).toEqual([asked, []]);
  expect(store.getSnapshot().connections.refresh).toMatchObject({ running: false, problem: null, lastSuccessAt: null });
  expect(await left(env)).toEqual([0, []]);
});

it("ends Alma's session too, which a login cut short leaves behind (bug: the next account read this one's pages)", async () => {
  const { store, cleared } = await student({ page: async () => undefined, file: async () => undefined });
  cleared.length = 0;
  await store.actions.account.removeUniLogin();
  expect(cleared).toEqual(expect.arrayContaining(["ovidius.uni-tuebingen.de", "alma.uni-tuebingen.de"]));
});
