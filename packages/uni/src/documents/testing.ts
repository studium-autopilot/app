/**
 * Test support, imported only by tests: an in-memory file system sharing its files with the fake transport, a harness around the
 * fake ILIAS (`fakeIlias.ts`), and container pages generated in the measured markup of `fixtures/ilias-pages/folder.html`.
 * Not part of the package API.
 */
import {
  berlinToday,
  bundledCatalog,
  foldForSearch,
  shortHash,
  type Clock,
  type ProgrammeCatalog,
} from "@studium-autopilot/core";
import type { ThrottleLimits } from "../config";
import { createFakeTransport, type SentRequest } from "../http/fakeTransport";
import { createSession } from "../http/session";
import { createThrottle } from "../http/throttle";
import { createVirtualTime } from "../http/virtualTime";
import { createIliasClient, type IliasClient } from "../ilias/client";

import type { LoginAttempt } from "../login/attempt";
import type { FileSystem, PageTexts } from "./fileSystem";
import { route, type FakeIlias } from "./fakeIlias";
import { MARK_END, MARK_START, type IndexedPage, type SearchIndex } from "./search";
import { documentsView } from "./queries";
import { createMemoryDocumentStore, type DocumentStore, type MemoryDocumentStore } from "./store";
import { syncDocuments, type SyncDeps } from "./sync";
import type { FolderEntry } from "./views";

export { I, type FakeIlias } from "./fakeIlias";
/** 16 Oct 2026, 10:00 Berlin (summer time). */
export const START = Date.UTC(2026, 9, 16, 8, 0);

export interface FakeFileSystem extends FileSystem {
  readonly files: Map<string, string>;
  readonly dirs: Set<string>;
  /** Throws from `move` when it returns true: a crash or a full disk. */
  failMove: ((from: string, to: string) => boolean) | null;
  /** Another app saves the file: new content (maybe of the same size) and a new modification time. */
  edit(path: string, content: string): void;
  /** Another app or iCloud only touches the file: a new modification time, the same content. */
  touch(path: string): void;
}

export const fakeSha = (content: string) => `${shortHash(content)}${shortHash(`#${content}`)}`.repeat(4);

const encoder = new (
  globalThis as unknown as { TextEncoder: new () => { encode(text: string): Uint8Array } }
).TextEncoder();

export function createFakeFileSystem(files: Map<string, string>): FakeFileSystem {
  const dirs = new Set<string>();
  // Modification times: 0 for every file written as `files.set`, a counter for edits and touches; moves keep them.
  const times = new Map<string, number>();
  let clock = 0;
  const below = (path: string) => [...files.keys()].filter((key) => key.startsWith(`${path}/`));
  const fs: FakeFileSystem = {
    files,
    dirs,
    failMove: null,
    exists: async (path) => files.has(path) || dirs.has(path) || below(path).length > 0,
    mkdir: async (path) => {
      for (let at = path; at; at = at.includes("/") ? at.slice(0, at.lastIndexOf("/")) : "") dirs.add(at);
    },
    move: async (from, to) => {
      if (fs.failMove?.(from, to)) throw new Error("move failed");
      const content = files.get(from);
      if (content !== undefined) {
        files.delete(from);
        files.set(to, content);
        times.set(to, times.get(from) ?? 0);
        times.delete(from);
        return;
      }
      const inside = below(from);
      if (!dirs.has(from) && inside.length === 0) throw new Error("move: nothing there");
      for (const key of inside) {
        files.set(to + key.slice(from.length), files.get(key) ?? "");
        times.set(to + key.slice(from.length), times.get(key) ?? 0);
        files.delete(key);
        times.delete(key);
      }
      for (const dir of [...dirs]) {
        if (dir !== from && !dir.startsWith(`${from}/`)) continue;
        dirs.delete(dir);
        dirs.add(to + dir.slice(from.length));
      }
    },
    // Memory has no platform step for a download; a test that needs the calls wraps it.
    adopt: async () => undefined,
    remove: async (path) => void files.delete(path),
    // In bytes, as on disk and as the transport counts a download.
    size: async (path) => {
      const content = files.get(path);
      return content === undefined ? null : encoder.encode(content).length;
    },
    modifiedAt: async (path) => (files.has(path) ? (times.get(path) ?? 0) : null),
    hashFile: async (path) => fakeSha(files.get(path) ?? ""),
    edit: (path, content) => {
      files.set(path, content);
      times.set(path, ++clock);
    },
    touch: (path) => void times.set(path, ++clock),
    list: async (path) => {
      const entries = new Map<string, boolean>();
      for (const key of [...files.keys(), ...dirs]) {
        if (!key.startsWith(`${path}/`)) continue;
        const [name = "", ...rest] = key.slice(path.length + 1).split("/");
        entries.set(name, entries.get(name) === true || rest.length > 0 || dirs.has(`${path}/${name}`));
      }
      if (!entries.size && !dirs.has(path)) return null;
      return [...entries].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, directory]) => ({ name, directory }));
    },
    removeEmptyDirectory: async (path) => {
      const inside = (key: string) => key.startsWith(`${path}/`);
      if (!below(path).length && ![...dirs].some(inside)) dirs.delete(path);
    },
  };
  return fs;
}

/** Fake PDFs are "%PDF|page 1|page 2…"; anything else has no text layer. Records which paths were read. */
export function pageTextsOf(files: Map<string, string>): PageTexts & { calls: string[] } {
  const calls: string[] = [];
  const read = async (path: string) => {
    calls.push(path);
    const content = files.get(path) ?? "";
    return content.startsWith("%PDF|") ? content.split("|").slice(1) : "unavailable";
  };
  return Object.assign(read, { calls });
}

export const pdf = (...pages: string[]) => ["%PDF", ...pages].join("|");

import { containerPage, membershipsPage, type PageItem } from "./testingPages";
export { containerPage, membershipsPage, type MembershipEntry, type PageItem } from "./testingPages";

export interface Harness {
  ilias: FakeIlias;
  client: IliasClient;
  store: MemoryDocumentStore;
  fs: FakeFileSystem;
  pageTexts: PageTexts & { calls: string[] };
  clock: Clock & { set(ms: number): void; advance(ms: number): void };
  catalog: ProgrammeCatalog;
  requests: SentRequest[];
  logins: LoginAttempt[];
  /** With `network`: requests in flight at most, and every request's start on the test clock. */
  load: { peak: number; starts: number[] };
  /** Waits on the test clock: with `network`, other requests and steps go on meanwhile. */
  sleep(ms: number): Promise<void>;
  /** With `network`: lets `ms` pass on the test clock outside a sync, so what a run left waiting (a slow write) settles. */
  pass(ms: number): Promise<void>;
  /** One run with the given budget (default 10 minutes). */
  sync(budgetMs?: number, onProgress?: SyncDeps["onProgress"]): ReturnType<typeof syncDocuments>;
}

/**
 * Without `network`, every request answers at once and `ilias.latencyMs` only moves the clock. With it, requests go through a
 * throttle of those limits and each takes `ilias.latencyMs` on virtual time, so requests at once overlap as on a phone.
 */
export function createHarness(options: { loginResult?: LoginAttempt; network?: ThrottleLimits } = {}): Harness {
  const time = createVirtualTime(START);
  const { clock, sleep } = time;
  const ilias: FakeIlias = { pages: new Map(), files: new Map(), intercept: null, latencyMs: 0 };
  const load = { peak: 0, starts: [] as number[] };
  let inFlight = 0;
  const transport = createFakeTransport(async (request) => {
    const latency = typeof ilias.latencyMs === "number" ? ilias.latencyMs : ilias.latencyMs(request);
    if (!options.network) clock.advance(latency);
    else {
      load.starts.push(clock.now());
      load.peak = Math.max(load.peak, ++inFlight);
      await sleep(latency);
      inFlight--;
    }
    return ilias.intercept?.(request) ?? route(ilias, request);
  });
  const throttle = options.network
    ? createThrottle(options.network, { clock, sleep })
    : { acquire: async () => () => undefined };
  const session = createSession({ service: "ilias", transport, throttle, userAgent: "test" });
  const logins: LoginAttempt[] = [];
  const client = createIliasClient({
    session,
    today: () => berlinToday(clock),
    logIn: async () => {
      const attempt = options.loginResult ?? { kind: "done", outcome: { kind: "ok", passwordSent: false } };
      logins.push(attempt);
      return attempt;
    },
  });
  const store = createMemoryDocumentStore();
  const fs = createFakeFileSystem(transport.files);
  const pageTexts = pageTextsOf(transport.files);
  const catalog = bundledCatalog();
  return {
    ilias,
    client,
    store,
    fs,
    pageTexts,
    clock,
    catalog,
    requests: transport.sent,
    logins,
    load,
    sleep,
    pass: (ms) => time.run(sleep(ms)),
    sync: (budgetMs = 600_000, onProgress) => {
      const run = syncDocuments({
        client,
        store,
        fs,
        pageTexts,
        clock,
        catalog,
        budget: { ms: budgetMs },
        ...(onProgress ? { onProgress } : {}),
      });
      return options.network ? time.run(run) : run;
    },
  };
}

export const B110_FOLDER = "Documents/B110 Einführung in die Betriebswirtschaftslehre";

/** A world of one course "B110 …" (ref 1000) whose pages the test sets with `serve`. */
export function oneCourse(h: Harness, rootItems: readonly PageItem[]): void {
  h.ilias.pages.set(
    "memberships",
    membershipsPage([{ ref: "1000", type: "crs", title: "B110 Einführung in die BWL" }]),
  );
  serve(h, "1000", "crs", rootItems);
}

export function serve(
  h: Harness,
  ref: string,
  type: string,
  items: readonly PageItem[],
  pageHtml = "",
  headerDescription?: string,
): void {
  h.ilias.pages.set(ref, containerPage(ref, type, items, pageHtml, headerDescription));
}

/** Paths of the files under Documents/, sorted. */
export function documentFiles(fs: FakeFileSystem): string[] {
  return [...fs.files.keys()].filter((path) => path.startsWith("Documents/")).sort();
}

/** One part of the Unterlagen view, for tests that look at one at a time. */
export const viewModules = async (store: DocumentStore) => (await documentsView(store)).modules;
export const viewRows = async (store: DocumentStore, node: string) =>
  (await documentsView(store)).folders.get(node) ?? [];
export const viewNew = async (store: DocumentStore) => (await documentsView(store)).newDocuments;

/** A row's name on disk, or an item's title. */
export const entryName = (row: FolderEntry) => (row.kind === "item" ? row.title : row.name);

/** A `SearchIndex` in memory that splits and folds words as the app's SQLite index does; snippets are whole pages. */
export function createMemorySearchIndex(): SearchIndex {
  const documents = new Map<string, { sha256: string; pages: readonly string[] }>();
  const wordsOf = (text: string) =>
    foldForSearch(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word !== "");
  const byPages = () => {
    const counts = new Map<string, number>();
    for (const { pages } of documents.values())
      for (const page of pages)
        for (const word of new Set(wordsOf(page))) counts.set(word, (counts.get(word) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([word]) => word);
  };
  return {
    versions: async () => new Map([...documents].map(([id, { sha256 }]) => [id, sha256])),
    put: async (id, sha256, pages) => void documents.set(id, { sha256, pages: [...pages] }),
    withoutText: async () => new Set([...documents].flatMap(([id, { pages }]) => (pages.length === 0 ? [id] : []))),
    remove: async (id) => void documents.delete(id),
    clear: async () => documents.clear(),
    wordsContaining: async (part, limit) =>
      byPages()
        .filter((word) => word.includes(part))
        .slice(0, limit),
    wordsOfLength: async (min, max, limit) =>
      byPages()
        .filter((word) => word.length >= min && word.length <= max)
        .slice(0, limit),
    pages: async (groups, limit) => {
      const found: (IndexedPage & { marks: number })[] = [];
      for (const [documentId, { pages }] of documents) {
        pages.forEach((text, index) => {
          const words = new Set(wordsOf(text));
          if (!groups.every((group) => group.some((word) => words.has(word)))) return;
          let marks = 0;
          const snippet = text.replace(/[\p{L}\p{N}]+/gu, (word) => {
            if (!groups.some((group) => group.includes(foldForSearch(word)))) return word;
            marks++;
            return `${MARK_START}${word}${MARK_END}`;
          });
          found.push({ documentId, page: index + 1, snippet, marks });
        });
      }
      return found
        .sort((a, b) => b.marks - a.marks)
        .slice(0, limit)
        .map(({ documentId, page, snippet }) => ({ documentId, page, snippet }));
    },
  };
}
