/**
 * Test support, imported only by tests: an in-memory file system sharing its files with the fake transport, a fake ILIAS that
 * serves container pages by ref id, and container pages generated in the measured markup of `fixtures/ilias-pages/folder.html`.
 * Not part of the package API.
 */
import { berlinToday, bundledCatalog, foldForSearch, shortHash, type Clock, type ProgrammeCatalog } from "@studium-autopilot/core";
import dashboard from "../../fixtures/ilias-pages/dashboard.html?raw";
import { fakeSession, html, redirect, type FakeReply, type SentRequest } from "../http/fakeTransport";
import { parseUrl, queryParam } from "../http/url";
import { createIliasClient, type IliasClient } from "../ilias/client";
import { withPageHeader } from "../ilias/testing";
import type { LoginAttempt } from "../login/attempt";
import type { FileSystem, PageTexts } from "./fileSystem";
import { MARK_END, MARK_START, type IndexedPage, type SearchIndex } from "./search";
import { documentsView } from "./queries";
import { createMemoryDocumentStore, type DocumentStore, type MemoryDocumentStore } from "./store";
import { syncDocuments, type SyncDeps } from "./sync";
import type { FolderEntry } from "./views";

export const I = "https://ovidius.uni-tuebingen.de";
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

const encoder = new (globalThis as unknown as { TextEncoder: new () => { encode(text: string): Uint8Array } }).TextEncoder();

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

export interface PageItem {
  ref: string;
  type: "fold" | "file" | "sess" | "grp" | "copa" | "exc" | "frm" | "tst" | "mep";
  title: string;
  /** Shown properties; files default to "pdf, 1.2 MB, 12. Okt 2026, 09:31". */
  props?: string[];
  description?: string;
  /** A group the student isn't in: its menu offers "join". */
  join?: true;
  /** Listed without a link, as ILIAS shows closed groups. */
  unlinked?: true;
}

const ICONS: Readonly<Record<PageItem["type"], string>> = {
  fold: "Ordner", file: "Datei", sess: "Sitzung", grp: "Gruppe", copa: "Inhaltsseite", exc: "Übung", frm: "Forum", tst: "Test",
  mep: "Medienpool",
};

function itemLink(item: PageItem): string {
  if (item.type === "file") return `${I}/ilias.php?baseClass=ilrepositorygui&amp;cmdNode=yt:oa&amp;cmdClass=ilObjFileGUI&amp;cmd=sendfile&amp;ref_id=${item.ref}`;
  if (item.type === "sess") return `${I}/ilias.php?baseClass=ilrepositorygui&amp;cmd=infoScreen&amp;ref_id=${item.ref}`;
  if (item.type === "mep") return `${I}/ilias.php?baseClass=ilMediaPoolPresentationGUI&amp;ref_id=${item.ref}&amp;cmd=`;
  return `${I}/goto.php/${item.type}/${item.ref}`;
}

/**
 * A container page as ILIAS 10 renders it (structure of folder.html), with the permalink of `type`/`ref` and `pageHtml` as the
 * page-editor content above the items; `headerDescription` adds the page header with that description (`ilias-markup.md`).
 */
export function containerPage(ref: string, type: string, items: readonly PageItem[], pageHtml = "", headerDescription?: string): string {
  const page = itemsPage(ref, type, items, pageHtml);
  return headerDescription === undefined ? page : withPageHeader(page, headerDescription);
}

function itemsPage(ref: string, type: string, items: readonly PageItem[], pageHtml: string): string {
  const rows = items.map((item) => {
    const props = item.props ?? (item.type === "file" ? ["pdf", "1.2 MB", "12. Okt 2026, 09:31"] : []);
    const properties = props.length
      ? `<div class="ilListItemSection il_ItemProperties">${props.map((p) => `<span class="il_ItemProperty">${p}&nbsp;&nbsp;</span>`).join("")}</div>`
      : "";
    const block = item.type === "sess" ? "sess" : "_other";
    const title = item.unlinked ? item.title : `<a href="${itemLink(item)}" class="il_ContainerItemTitle">${item.title}</a>`;
    const description = item.description ? `<div class="il_Description">${item.description}</div>` : "";
    const join = item.join ? `<div class="il_ItemActions"><a href="${I}/ilias.php?baseClass=ilrepositorygui&amp;cmd=join&amp;ref_id=${item.ref}">Beitreten</a></div>` : "";
    return `<li id="item_row_${block}-${item.ref}" class="ilCLI ilObjListRow">
<div class="ilContainerListItemOuter" data-list-item-id="lg_div_${item.ref}_pref_${ref}" id="lg_div_${item.ref}_pref_${ref}">
<div class="ilContainerListItemIcon"><img alt="${ICONS[item.type]}" src="./images/standard/icon_${item.type}.svg" class="ilListItemIcon" /></div>
<div class="ilContainerListItemContent"><div class="il_ContainerListItem"><div class="il_ContainerItemTitle form-inline"><h3 class="il_ContainerItemTitle">
${title}</h3></div>${description}${properties}${join}</div></div></div></li>`;
  });
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8" /><title>Test</title></head><body><div class="il-layout-page">
<header><ul class="il-maincontrols-metabar" role="menubar"><li role="none"><button class="btn btn-bulky">Benutzermenü</button></li></ul></header>
<main class="il-layout-page-content"><div id="ilContentContainer"><div class="row"><div id="il_center_col" class="col-sm-12">
<!--COPage-PageTop-->${pageHtml}
<div id="bl_cntr_1" class="ilContainerBlock form-inline"><ul class="ilContainerItemsContainer">${rows.join("\n")}</ul></div>
</div></div></div></main></div>
<script>il.Util.addOnLoad(function() { document.getElementById("x").addEventListener('click', e => il.Footer.permalink.copyText("${I}/goto.php/${type}/${ref}")); });</script>
</body></html>`;
}

export interface MembershipEntry {
  ref: string;
  type: "crs" | "grp";
  title: string;
  description?: string;
  /** The "Veranstaltungszeitraum" text, e.g. "12. Okt 2026 - 5. Feb 2027". */
  period?: string;
}

/** "Meine Kurse und Gruppen" in the structure of memberships.html (and the measured course period property). */
export function membershipsPage(entries: readonly MembershipEntry[], heading = "Wintersemester 2026/27"): string {
  const items = entries.map((entry) => `<li class="il-std-item-container"><div class="il-item il-std-item"><div class="media">
<div class="media-left"><img class="icon custom medium" src="./images/standard/icon_${entry.type}.svg" alt="${entry.type === "crs" ? "Kurs" : "Gruppe"}"/></div>
<div class="media-body"><h4 class="il-item-title"><a href="${I}/goto.php/${entry.type}/${entry.ref}">${entry.title}</a></h4>
${entry.description ? `<div class="il-item-description">${entry.description}</div>` : ""}
${entry.period ? `<hr class="il-item-divider" /><div class="row"><div class="col-md-6 il-multi-line-cap-3"><span class="il-item-property-name">Veranstaltungszeitraum</span><span class="il-item-property-value">${entry.period}</span></div></div>` : ""}</div></div></div></li>`);
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8" /><title>Meine Kurse</title></head><body><div class="il-layout-page">
<header><ul class="il-maincontrols-metabar" role="menubar"><li role="none"><button class="btn btn-bulky">Benutzermenü</button></li></ul></header>
<main class="il-layout-page-content"><div id="ilContentContainer"><div class="row"><div id="il_center_col" class="col-sm-12">
<div class="il-panel-listing-std-container"><h2>${heading}</h2><div class="il-item-group"><div class="il-item-group-items"><ul>${items.join("\n")}</ul></div></div></div>
</div></div></div></main></div></body></html>`;
}

export interface FakeIlias {
  /**
   * Container pages by ref id (a media pool folder's by `mep:<pool ref>:<folder id>`), and "memberships". A string is served as
   * an HTML page.
   */
  pages: Map<string, string | FakeReply>;
  /** File bodies by ref id, "f<file id>" or the video's file name. */
  files: Map<string, string>;
  /** Answers instead of the tables when it returns a reply (errors mid-run). */
  intercept: ((request: SentRequest) => FakeReply | null) | null;
  /** Milliseconds every request takes on the test clock. */
  latencyMs: number;
}

function route(ilias: FakeIlias, request: SentRequest): FakeReply {
  const parsed = parseUrl(request.url);
  const path = parsed?.path ?? "";
  const reply = (key: string): FakeReply => {
    const page = ilias.pages.get(key);
    return page === undefined ? { status: 404, body: "" } : typeof page === "string" ? html(page) : page;
  };
  const file = (key: string): FakeReply => {
    const body = ilias.files.get(key);
    return body === undefined ? { status: 404, body: "" } : { status: 200, headers: { "content-type": "application/octet-stream" }, body };
  };
  if (path.startsWith("/deliver.php/")) return file(path.slice(path.lastIndexOf("/") + 1));
  const fileId = queryParam(request.url, "file_id");
  if (fileId) return file(`f${fileId.replace(/^\D+/, "")}`);
  const copa = /^\/goto\.php\/copa\/(\d+)$/.exec(path);
  if (copa) return reply(copa[1] ?? "");
  // As measured: a pool's permalink redirects to its root folder's view; a folder's page names it by `mepitem_id`.
  const pool = /^\/goto\.php\/mep\/(\d+)$/.exec(path);
  if (pool) return redirect(`${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&ref_id=${pool[1] ?? ""}`);
  const download = /^\/goto\.php\/file\/(\d+)\/download$/.exec(path);
  if (download) return file(download[1] ?? "");
  if (path !== "/ilias.php") return { status: 404, body: "" };
  const baseClass = (queryParam(request.url, "baseClass") ?? "").toLowerCase();
  if (baseClass === "ilmembershipoverviewgui") return reply("memberships");
  if (baseClass === "ildashboardgui") return html(dashboard);
  const ref = queryParam(request.url, "ref_id") ?? "";
  const poolItem = baseClass === "ilmediapoolpresentationgui" ? queryParam(request.url, "mepitem_id") : null;
  if (poolItem) return queryParam(request.url, "cmd") === "listMedia" ? reply(`mep:${ref}:${poolItem}`) : { status: 404, body: "" };
  return queryParam(request.url, "cmd") === "sendfile" ? file(ref) : reply(ref);
}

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
  /** One run with the given budget (default 10 minutes). */
  sync(budgetMs?: number, onProgress?: SyncDeps["onProgress"]): ReturnType<typeof syncDocuments>;
}

export function createHarness(options: { loginResult?: LoginAttempt } = {}): Harness {
  let now = START;
  const clock = { now: () => now, set: (ms: number) => void (now = ms), advance: (ms: number) => void (now += ms) };
  const ilias: FakeIlias = { pages: new Map(), files: new Map(), intercept: null, latencyMs: 0 };
  const { session, transport } = fakeSession((request) => {
    now += ilias.latencyMs;
    return ilias.intercept?.(request) ?? route(ilias, request);
  });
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
    ilias, client, store, fs, pageTexts, clock, catalog, requests: transport.sent, logins,
    sync: (budgetMs = 600_000, onProgress) => syncDocuments({ client, store, fs, pageTexts, clock, catalog, budget: { ms: budgetMs }, onProgress }),
  };
}

export const B110_FOLDER = "Documents/B110 Einführung in die Betriebswirtschaftslehre";

/** A world of one course "B110 …" (ref 1000) whose pages the test sets with `serve`. */
export function oneCourse(h: Harness, rootItems: readonly PageItem[]): void {
  h.ilias.pages.set("memberships", membershipsPage([{ ref: "1000", type: "crs", title: "B110 Einführung in die BWL" }]));
  serve(h, "1000", "crs", rootItems);
}

export function serve(h: Harness, ref: string, type: string, items: readonly PageItem[], pageHtml = "", headerDescription?: string): void {
  h.ilias.pages.set(ref, containerPage(ref, type, items, pageHtml, headerDescription));
}

/** Paths of the files under Documents/, sorted. */
export function documentFiles(fs: FakeFileSystem): string[] {
  return [...fs.files.keys()].filter((path) => path.startsWith("Documents/")).sort();
}

/** One part of the Unterlagen view, for tests that look at one at a time. */
export const viewModules = async (store: DocumentStore) => (await documentsView(store)).modules;
export const viewRows = async (store: DocumentStore, node: string) => (await documentsView(store)).folders.get(node) ?? [];
export const viewNew = async (store: DocumentStore) => (await documentsView(store)).newDocuments;

/** A row's name on disk, or an item's title. */
export const entryName = (row: FolderEntry) => (row.kind === "item" ? row.title : row.name);

/** A `SearchIndex` in memory that splits and folds words as the app's SQLite index does; snippets are whole pages. */
export function createMemorySearchIndex(): SearchIndex {
  const documents = new Map<string, { sha256: string; pages: readonly string[] }>();
  const wordsOf = (text: string) => foldForSearch(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word !== "");
  const byPages = () => {
    const counts = new Map<string, number>();
    for (const { pages } of documents.values()) for (const page of pages) for (const word of new Set(wordsOf(page))) counts.set(word, (counts.get(word) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([word]) => word);
  };
  return {
    versions: async () => new Map([...documents].map(([id, { sha256 }]) => [id, sha256])),
    put: async (id, sha256, pages) => void documents.set(id, { sha256, pages: [...pages] }),
    remove: async (id) => void documents.delete(id),
    clear: async () => documents.clear(),
    wordsContaining: async (part, limit) => byPages().filter((word) => word.includes(part)).slice(0, limit),
    wordsOfLength: async (min, max, limit) => byPages().filter((word) => word.length >= min && word.length <= max).slice(0, limit),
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
      return found.sort((a, b) => b.marks - a.marks).slice(0, limit).map(({ documentId, page, snippet }) => ({ documentId, page, snippet }));
    },
  };
}
