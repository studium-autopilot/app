/**
 * The copy on the student's server when this device loses its files: their notes may be nowhere else by then (`mirrorKeep.ts`).
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import type { ICloudDrive } from "../native/documentFiles";
import { createWebMirror } from "../native/webMirror";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { LOGIN, NOON, onServer, pushed } from "./testing/mirrorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

const HOUR = 3_600_000;
const stores: AppStoreHandle[] = [];
async function closeStores(): Promise<void> {
  while (stores.length) await stores.pop()?.close();
}
afterEach(closeStores);

const shaOf = (text: string) => createHash("sha256").update(text).digest("hex");

function pdfs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? pdfs(join(dir, entry.name)) : entry.name.endsWith(".pdf") ? [join(dir, entry.name)] : [],
  );
}

/** A student's device with everything on their server, one file annotated. */
async function copied({ inCloud = false } = {}) {
  const server = createWebMirror("up");
  const state = {
    account: "a" as string | null,
    folder: "A" as string | null,
    marked: false,
    now: NOON,
    full: false,
    losesAnswer: false,
  };
  const open = async (env: TestEnvironment) => {
    const cloudFolder = (account: string) => join(env.root, `iCloud ${account}`, "Documents");
    const iCloud: ICloudDrive = {
      folder: async () => {
        if (state.account === null) return null;
        mkdirSync(cloudFolder(state.account), { recursive: true });
        return { uri: pathToFileURL(cloudFolder(state.account)).href, account: state.account };
      },
      listed: async () => true,
      uploadProblem: async () => null,
    };
    const store = createAppStore({
      ...env.deps({ now: () => state.now }),
      iCloud,
      deviceMarker: {
        present: async () => state.marked,
        set: async () => (state.marked = true),
        folder: async () => state.folder,
      },
      autoRefresh: false,
      mirror: {
        // Full in the moment between the last upload and the manifest.
        fetch: async (url, init) => {
          if (state.full && init.method === "PUT" && url.endsWith("manifest.json"))
            return { status: 507, url, text: async () => "" };
          const answer = await server.fetch(url, init);
          if (!state.losesAnswer || init.method !== "PUT" || !url.includes("/blobs/")) return answer;
          // The upload arrives, and the time for the push is over before its answer comes.
          state.losesAnswer = false;
          state.now += HOUR;
          throw new TypeError("Network request failed");
        },
        standIn: true,
      },
    });
    stores.push(store);
    await store.ready;
    return store;
  };
  const env = createTestEnvironment();
  const store = await open(env);
  if (inCloud) await store.actions.settings.setDocumentStorage("icloud");
  await store.actions.account.saveUniLogin("demo", "x");
  await store.actions.account.refresh();
  state.now += HOUR;
  await store.actions.account.refresh();
  const documents = inCloud ? join(env.root, "iCloud a", "Documents") : join(env.root, "Documents");
  const annotated = pdfs(documents).sort()[0] ?? "";
  writeFileSync(annotated, "the student's notes");
  await store.actions.mirror.enableMirror(LOGIN);
  await pushed(store);
  const notes = shaOf("the student's notes");
  const before = onServer(server);
  expect(before.blobs).toContain(notes);
  expect(before.manifest?.files.length).toBeGreaterThan(20);
  return { env, store, state, server, open, documents, annotated, notes, before };
}

const refreshed = async (store: AppStoreHandle, state: { now: number }) => {
  state.now += HOUR;
  await store.actions.account.refresh();
  await pushed(store);
};

/** Every file of before is still named and there, and nothing is named that isn't. */
function expectAllKept(after: ReturnType<typeof onServer>, before: ReturnType<typeof onServer>, notes: string): void {
  const files = after.manifest?.files ?? [];
  const named = new Set(files.map((file) => file.sha256));
  expect(before.blobs.filter((blob) => !named.has(blob))).toEqual([]);
  expect([...named].filter((blob) => !after.blobs.includes(blob))).toEqual([]);
  expect(new Set(files.map((file) => file.path)).size).toBe(files.length);
  expect(files.find((file) => file.sha256 === notes)?.edited).toBe(true);
}

describe("the copy on the student's server", () => {
  it.each([null, "b"])("keeps the notes when iCloud Drive goes off or changes its account (%s)", async (account) => {
    const { store, state, server, notes, before } = await copied({ inCloud: true });
    state.account = account;
    await refreshed(store, state);
    const after = onServer(server);
    expectAllKept(after, before, notes);
    // ILIAS's file has its place again, the notes lie beside it.
    expect(after.manifest?.files).toHaveLength((before.manifest?.files.length ?? 0) + 1);
    expect(after.manifest?.files.find((file) => file.sha256 === notes)?.path).toMatch(/ \(mit Notizen\)\.pdf$/);
    expect(store.getSnapshot().mirror).toMatchObject({ problem: null, files: after.manifest?.files.length });
    // Nothing more goes while nothing changes.
    const requests = server.requests.length;
    await store.foreground();
    await pushed(store);
    expect(server.requests).toHaveLength(requests);

    // The iCloud Drive of before is back with the annotated file: one file again.
    state.account = "a";
    await refreshed(store, state);
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(notes);
  });

  it("stays whole when a push runs before anything loaded again", async () => {
    const { env, state, server, open, notes, before } = await copied({ inCloud: true });
    await closeStores();
    state.account = null;
    state.now += HOUR;
    const again = await open(env);
    await again.actions.mirror.checkMirror();
    await pushed(again);
    expectAllKept(onServer(server), before, notes);
    expect(onServer(server).manifest?.files).toEqual(before.manifest?.files);
  });

  it("keeps the notes when a backup comes onto another phone, whose downloads aren't in it", async () => {
    const { env, state, server, open, notes, before } = await copied();
    await closeStores();
    const phone = createTestEnvironment();
    for (const suffix of ["", "-wal"])
      if (existsSync(env.dbPath + suffix)) copyFileSync(env.dbPath + suffix, phone.dbPath + suffix);
    for (const key of ["uni.username", "uni.password", "mirror.password"])
      await phone.secrets.set(key, (await env.secrets.get(key)) ?? "");
    state.marked = false;
    await refreshed(await open(phone), state);
    expectAllKept(onServer(server), before, notes);
  });

  it("keeps the notes when another phone without the backup takes the copy over", async () => {
    const { state, server, open, notes, before } = await copied();
    await closeStores();
    state.marked = false;
    const other = await open(createTestEnvironment());
    await other.actions.account.saveUniLogin("demo", "x");
    await other.actions.account.refresh();
    expect(await other.actions.mirror.enableMirror(LOGIN)).toBe("other-device");
    await other.actions.mirror.takeOverMirror();
    await pushed(other);
    expectAllKept(onServer(server), before, notes);
    expect(other.getSnapshot().mirror.problem).toBeNull();
  });

  it("stays whole while Android can't read the folder", async () => {
    const { env, store, state, server, documents, before } = await copied();
    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    state.folder = null;
    await refreshed(store, state);
    expect(onServer(server)).toEqual(before);
  });

  it("follows the student: more notes replace theirs without a second copy, a deleted file goes", async () => {
    const { store, state, server, annotated, notes, before } = await copied();
    writeFileSync(annotated, "the student's notes, and more of them");
    await refreshed(store, state);
    const more = shaOf("the student's notes, and more of them");
    expect(onServer(server).blobs).toContain(more);
    expect(onServer(server).blobs).not.toContain(notes);
    expect(onServer(server).manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);

    rmSync(annotated);
    await refreshed(store, state);
    expect(onServer(server).blobs).not.toContain(more);
    expect(onServer(server).manifest?.files).toHaveLength((before.manifest?.files.length ?? 0) - 1);
  });

  it.each(["writes on", "deletes the file", "loses the folder"])(
    "forgets no upload whose manifest failed when the student then %s",
    async (then) => {
      const { env, store, state, server, documents, annotated, notes, before } = await copied();
      const count = before.manifest?.files.length ?? 0;
      writeFileSync(annotated, "the student's notes, and more of them");
      state.full = true;
      await refreshed(store, state);
      const more = shaOf("the student's notes, and more of them");
      expect(onServer(server).blobs).toContain(more);
      expect(onServer(server).manifest).toEqual(before.manifest);

      state.full = false;
      if (then === "writes on") writeFileSync(annotated, "the student's notes, all of them");
      else if (then === "deletes the file") rmSync(annotated);
      else {
        await until(() => renameSync(documents, join(env.root, "Documents-out")));
        state.folder = null;
      }
      await refreshed(store, state);
      const { blobs, manifest } = onServer(server);
      expect(blobs).not.toContain(notes);
      expect(blobs.includes(more)).toBe(then === "loses the folder");
      expect(blobs.includes(shaOf("the student's notes, all of them"))).toBe(then === "writes on");
      expect(manifest?.files).toHaveLength(then === "deletes the file" ? count - 1 : count);
      expect(new Set(manifest?.files.map((file) => file.sha256))).toEqual(new Set(blobs));
    },
  );

  it.each(["the student's notes", "other notes"])(
    "keeps notes two files share when one is deleted and the other out of reach (%s)",
    async (text) => {
      const { env, store, state, server, documents, annotated } = await copied();
      const other = pdfs(documents).sort()[1] ?? "";
      for (const file of [annotated, other]) writeFileSync(file, text);
      state.full = true;
      await refreshed(store, state);
      rmSync(annotated);
      await refreshed(store, state);

      state.full = false;
      await until(() => renameSync(documents, join(env.root, "Documents-out")));
      state.folder = null;
      await refreshed(store, state);
      const { blobs, manifest } = onServer(server);
      expect(blobs).toContain(shaOf(text));
      expect(manifest?.files.filter((file) => file.sha256 === shaOf(text))).toHaveLength(1);
    },
  );

  it("names an upload whose answer got lost, also when the file is out of reach by then", async () => {
    const { env, store, state, server, documents, annotated, notes, before } = await copied();
    writeFileSync(annotated, "the student's notes, and more of them");
    const more = shaOf("the student's notes, and more of them");
    state.losesAnswer = true;
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(more);
    expect(onServer(server).manifest?.files.map((file) => file.sha256)).not.toContain(more);

    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    state.folder = null;
    await refreshed(store, state);
    const { blobs, manifest } = onServer(server);
    expect(blobs).toContain(more);
    expect(blobs).not.toContain(notes);
    expect(manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);
    expect(new Set(manifest?.files.map((file) => file.sha256))).toEqual(new Set(blobs));
  });

  it("takes a file ILIAS has under a new id for the one it was", async () => {
    const { env, store, state, server, open, annotated, notes, before } = await copied();
    await store.close();
    stores.pop();
    const db = openNodeDb(env.dbPath);
    const rows = await db.all<{ id: string; data: string }>("SELECT id, data FROM doc_document");
    const old = rows.find((row) => annotated.endsWith((JSON.parse(row.data) as { name: string }).name));
    // What `adoptPredecessor` leaves when a teacher uploads the file anew.
    const row = JSON.stringify({ ...JSON.parse(old?.data ?? "{}"), id: "999999", replaces: [old?.id] });
    await db.run("DELETE FROM doc_document WHERE id = ?", [old?.id ?? ""]);
    await db.run("INSERT INTO doc_document (id, data) VALUES (?, ?)", ["999999", row]);
    await db.close();

    const again = await open(env);
    const push = async () => {
      state.now += HOUR;
      await again.actions.mirror.setMirrorOn(false);
      await again.actions.mirror.setMirrorOn(true);
      await pushed(again);
    };
    await push();
    expect(onServer(server).manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);
    expect(onServer(server).blobs).toContain(notes);
    writeFileSync(annotated, "the student's notes, and more of them");
    await push();
    expect(onServer(server).manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);
    expect(onServer(server).blobs).not.toContain(notes);
  });
});
