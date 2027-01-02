/**
 * Test support, imported only by tests: a student's device with everything on their server and one file annotated, and what can go
 * wrong around it (`appStore.mirrorKeeps.test.ts`, `appStore.mirrorCut.test.ts`).
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect } from "vitest";
import type { ICloudDrive } from "../../native/documentFiles";
import type { AppFileSystem } from "../../native/files";
import { createWebMirror } from "../../native/webMirror";
import { createTestEnvironment, type TestEnvironment } from "../../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../appStore";
import { LOGIN, NOON, onServer, pushed } from "./mirrorStore";

export const HOUR = 3_600_000;
const stores: AppStoreHandle[] = [];
/** For each test file's `afterEach`. */
export async function closeStores(): Promise<void> {
  while (stores.length) await stores.pop()?.close();
}

export const shaOf = (text: string) => createHash("sha256").update(text).digest("hex");

export function pdfs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? pdfs(join(dir, entry.name)) : entry.name.endsWith(".pdf") ? [join(dir, entry.name)] : [],
  );
}

/** A student's device with everything on their server, one file annotated. */
export async function copied({ inCloud = false } = {}) {
  const server = createWebMirror("up");
  const state = {
    account: "a" as string | null,
    folder: "A" as string | null,
    marked: false,
    now: NOON,
    full: false,
    losesAnswerTo: null as string | null,
    onUpload: null as (() => void) | null,
    refusesDelete: false,
    /** The next upload breaks off: the server keeps what arrived, as rclone does; with "late" the push's time is over too. */
    cutsUpload: null as "lost" | "late" | null,
    /** HEAD answers without a size. */
    tellsNoSize: false,
    /** HEAD answers with another size than the file has: always the same one, or one that goes with the file. */
    tellsFalseSizes: false as boolean | "longer",
    /** Files iCloud only shows a placeholder of. */
    placeholder: null as string | null,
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
    const deps = env.deps({ now: () => state.now++ });
    const isPlaceholder = (path: string) => state.placeholder !== null && path.endsWith(state.placeholder);
    const files: AppFileSystem = Object.assign(Object.create(deps.files) as AppFileSystem, {
      stat: async (path: string) =>
        isPlaceholder(path) ? { size: null, modifiedAt: null } : await deps.files.stat(path),
      readBytes: async (path: string) =>
        isPlaceholder(path) ? Promise.reject(new Error("not downloaded")) : await deps.files.readBytes(path),
    });
    const store = createAppStore({
      ...deps,
      files,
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
          const request = `${init.method} ${url.includes("/blobs/") ? "blob" : "manifest"}`;
          if (state.full && request === "PUT manifest" && url.endsWith("manifest.json"))
            return { status: 507, url, text: async () => "" };
          if (state.refusesDelete && request === "DELETE blob") return { status: 503, url, text: async () => "" };
          if (request === "PUT blob") state.onUpload?.();
          const answer = await server.fetch(url, init);
          if (state.tellsNoSize && init.method === "HEAD") return { ...answer, headers: { get: () => null } };
          if (state.tellsFalseSizes && init.method === "HEAD" && answer.status === 200) {
            const size = Number(answer.headers?.get("content-length"));
            const told = state.tellsFalseSizes === "longer" ? String(size + 28) : "100000";
            return { ...answer, headers: { get: (name) => (name === "content-length" ? told : null) } };
          }
          if (state.cutsUpload && request === "PUT blob") {
            if (state.cutsUpload === "late") state.now += HOUR;
            state.cutsUpload = null;
            cutShort(server, url.slice(url.lastIndexOf("/") + 1));
            throw new TypeError("Network request failed");
          }
          if (state.losesAnswerTo !== request) return answer;
          // It arrives, and the time for the push is over before its answer comes.
          state.losesAnswerTo = null;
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

/** The server has only the beginning of this blob. */
export function cutShort(server: { files: Map<string, Uint8Array> }, sha: string): void {
  const path = `studium-autopilot/blobs/${sha}`;
  server.files.set(path, (server.files.get(path) ?? new Uint8Array()).slice(0, 5));
}

export const refreshed = async (store: AppStoreHandle, state: { now: number }) => {
  state.now += HOUR;
  await store.actions.account.refresh();
  await pushed(store);
};

/** Every file of before is still named and there, and nothing is named that isn't. */
export function expectAllKept(
  after: ReturnType<typeof onServer>,
  before: ReturnType<typeof onServer>,
  notes: string,
): void {
  const files = after.manifest?.files ?? [];
  const named = new Set(files.map((file) => file.sha256));
  expect(before.blobs.filter((blob) => !named.has(blob))).toEqual([]);
  expect([...named].filter((blob) => !after.blobs.includes(blob))).toEqual([]);
  expect(new Set(files.map((file) => file.path)).size).toBe(files.length);
  expect(files.find((file) => file.sha256 === notes)?.edited).toBe(true);
}

/** What the server has as this blob, as text. */
export const held = ({ files }: { files: Map<string, Uint8Array> }, sha: string): string | undefined => {
  const bytes = files.get(`studium-autopilot/blobs/${sha}`);
  return bytes && new TextDecoder().decode(bytes);
};

/** The hashes the server's manifest names. */
export const named = (server: Parameters<typeof onServer>[0]): string[] =>
  onServer(server).manifest?.files.map((file) => file.sha256) ?? [];
