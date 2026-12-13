/**
 * The Unterlagen side of the store: the document sync (packages/uni/src/documents) on the SQLite store and the app's file
 * system, taps that download one file, "seen", and the snapshot the screens read. The package builds the whole view from one read
 * of the store after every change; this maps it to the screens' rows, so `folder(id)` answers from memory. While the files move
 * between the device and iCloud Drive (`documentStorage.ts`), nothing here touches them.
 */
import {
  documentsView,
  downloadDocument,
  markChangesSeen as markSeenInStore,
  markSeen,
  iliasMemberships,
  myIliasGroups,
  recoverAfterRestore,
  rowsInWeek,
  searchDocuments,
  updateSearchIndex,
  syncDocuments,
  type DocumentStore,
  type ChangeView,
  type DocumentView,
  type FolderEntry,
  type FolderView,
  type ItemView,
  type IliasClient,
  type PageTexts,
  type SyncProgress,
  type SyncReport,
} from "@studium-autopilot/uni";
import { berlinToday, catalogOf, type IsoDate, type ModuleCode, type ProgrammeCatalog } from "@studium-autopilot/core";
import type { AppFileSystem } from "../native/files";
import type { ChangeEntry, CoursePage, DocumentSearch, DocumentsSnapshot, DownloadOutcome, FileRow, FolderContents, FolderRow, ItemEntry, PreparedFile } from "../state/documents";
import { outcomeOfDownload } from "./problems";
import { setDevice, type Runtime } from "./runtime";
import { adoptDatabase, containerMarked } from "./sync/deviceId";

export const EMPTY_DOCUMENTS: DocumentsSnapshot = { modules: [], newFiles: [], coursePages: [], changes: [], folder: () => null, file: () => null };

const noPageTexts: PageTexts = async () => "unavailable";
export const pageTextsOf = (rt: Runtime): PageTexts => rt.deps.pageTexts ?? noPageTexts;

function fileRow(view: DocumentView, fs: AppFileSystem, downloading: ReadonlySet<string>, topFolderId: string): FileRow {
  const onDisk = view.status === "new" || view.status === "seen";
  const pages = view.newVersion?.changedPages;
  return {
    id: view.id,
    title: view.title,
    fileName: view.name,
    extension: view.extension ?? "",
    sizeBytes: view.size,
    modifiedOn: view.modifiedDate,
    state: downloading.has(view.id) ? "downloading" : view.status,
    newVersion: view.newVersion ? { changedPages: pages === "unknown" || !pages ? [] : pages.map((r) => [r.from, r.to] as const) } : null,
    removedInIlias: view.removed,
    uri: onDisk && view.path ? fs.uri(view.path) : null,
    moduleCode: view.moduleCode,
    iliasUrl: view.iliasUrl,
    description: view.description,
    properties: view.properties,
    change: view.change,
    topFolderId,
  };
}

const itemEntry = (view: ItemView): ItemEntry => ({
  id: view.id, type: view.type, title: view.title, description: view.description, properties: view.properties, iliasUrl: view.iliasUrl,
  ownLink: view.ownLink, blockTitle: view.blockTitle, change: view.change, facts: view.facts,
});

const folderRow = (view: FolderView, moduleCode: ModuleCode | null): FolderRow => ({
  id: view.id,
  title: view.title,
  moduleCode,
  fileCount: view.documents,
  newCount: view.newDocuments,
  newVersionCount: view.newVersions,
  newItemCount: view.newItems,
  textChangeCount: view.textChanges,
  change: view.change,
  iliasUrl: view.iliasUrl,
  session: view.session && {
    date: view.session.date, startMinute: view.session.startMinute, endMinute: view.session.endMinute, endDate: view.session.endDate,
    topic: view.session.title,
  },
  description: view.description,
  empty: view.empty,
  unreadable: view.unreadable,
  pending: view.pending,
});

export async function buildDocumentsSnapshot(
  store: DocumentStore,
  fs: AppFileSystem,
  downloading: ReadonlySet<string>,
  today: IsoDate,
): Promise<{ snapshot: DocumentsSnapshot; paths: Map<string, string> }> {
  const view = await documentsView(store);
  const modules: FolderRow[] = view.modules.map((m) => ({
    id: m.key, title: m.name, moduleCode: m.moduleCode, fileCount: m.documents, newCount: m.newDocuments, newVersionCount: m.newVersions,
    newItemCount: m.newItems, textChangeCount: m.textChanges, change: null, iliasUrl: m.iliasUrl, session: null, description: "", empty: false,
    unreadable: false, pending: m.pending,
  }));
  const contents = new Map<string, FolderContents>();
  const visit = (folder: FolderRow, ancestors: readonly FolderRow[]): void => {
    if (contents.has(folder.id)) return;
    const rows = view.folders.get(folder.id) ?? [];
    const folders = rows.filter((r): r is FolderView => r.kind === "folder").map((r) => folderRow(r, folder.moduleCode));
    const top = ancestors[0]?.id ?? folder.id;
    const files = rows.filter((r): r is DocumentView => r.kind === "document").map((r) => fileRow(r, fs, downloading, top));
    const items = rows.filter((r): r is ItemView => r.kind === "item").map(itemEntry);
    const order = rows.map((r) => ({ kind: r.kind === "document" ? ("file" as const) : r.kind, id: r.id }));
    const pageChange = view.pageChanges.get(folder.id) ?? null;
    contents.set(folder.id, { folder, ancestors, folders, files, items, order, page: view.pages.get(folder.id) ?? [], pageChange });
    for (const sub of folders) visit(sub, [...ancestors, folder]);
  };
  for (const module of modules) visit(module, []);
  const files = new Map([...contents.values()].flatMap((folder) => folder.files.map((file): [string, FileRow] => [file.id, file])));
  // Every shown file is in some folder's rows, so the new ones carry their top folder from there.
  const newFiles = view.newDocuments.map((r) => files.get(r.id) ?? fileRow(r, fs, downloading, ""));
  const coursePages = view.coursePages.map((page): CoursePage => ({
    folderId: page.key, moduleCode: page.moduleCode, courseName: page.name, iliasUrl: page.iliasUrl, blocks: page.blocks,
    thisWeek: rowsInWeek(page.datedRows, today),
    change: page.change,
  }));
  const moduleCodes = new Map(modules.map((m) => [m.id, m.moduleCode]));
  const entryOf = (entry: FolderEntry, top: string): ChangeEntry["entry"] =>
    entry.kind === "folder"
      ? { kind: "folder", row: folderRow(entry, moduleCodes.get(top) ?? null) }
      : entry.kind === "document"
        ? { kind: "file", row: files.get(entry.id) ?? fileRow(entry, fs, downloading, top) }
        : { kind: "item", row: itemEntry(entry) };
  const changes = view.changes.map(({ top, node, entry, courseId: _course, ...mark }: ChangeView): ChangeEntry => ({
    ...mark, moduleId: top, folderId: node, entry: entry && entryOf(entry, top),
  }));
  const paths = new Map(
    [...view.folders.values()].flatMap((rows) => rows.flatMap((r): [string, string][] => (r.kind === "document" && r.path ? [[r.id, r.path]] : []))),
  );
  return { snapshot: { modules, newFiles, coursePages, changes, folder: (id) => contents.get(id) ?? null, file: (id) => files.get(id) ?? null }, paths };
}

/**
 * At launch, before any sync. A missing device marker means a fresh or restored container. A database this container didn't make
 * takes a new device id first (`adoptDatabase`, docs/sync.md › A database in another container): its old folder may hold what the
 * old install wrote after the backup. After a backup restore the database came back without the downloaded files (they are
 * excluded from backup), so they download again instead of counting as deleted by the student. Files still on disk, as on the
 * first launch of a build with the exclusion, are excluded now. The marker comes last, so a launch cut short does it all again,
 * but takes no second id.
 *
 * Where the files' folder can't be read yet (Android after a restore or a reinstall, until the student picks it again), the new id
 * is taken all the same, and only the files' check and the marker wait: for the first document sync with the folder
 * (`settleContainer`) or the next launch. Files it can't see must never count as deleted, nor a restored database sync under the
 * old install's id.
 */
export async function adoptContainer(rt: Runtime): Promise<void> {
  const marker = rt.deps.deviceMarker;
  if (!marker || (await marker.present())) return;
  await adoptDatabase(rt);
  const folder = marker.folder ? await marker.folder() : undefined;
  rt.containerUnchecked = folder === null;
  if (rt.containerUnchecked) return;
  const { onDisk } = await recoverAfterRestore(rt.documentStore, rt.deps.files, rt.deps.clock);
  await rt.deps.excludeFromBackup?.(onDisk.map((path) => rt.deps.files.uri(path)));
  if (folder) await setDevice(rt, "checkedFolder", folder);
  if (await marker.set()) await containerMarked(rt);
}

/** Time one pass may read PDFs before it checks again whether the app is still in the foreground. */
const INDEX_SLICE_MS = 5_000;

/**
 * Reads new downloads into the search index while the app is in the foreground, never in the background task, whose time
 * belongs to the downloads. One pass at a time; a pass after each refresh and tap picks up what is new.
 */
export function indexForSearch(rt: Runtime): Promise<void> {
  rt.indexing ??= (async () => {
    try {
      while (rt.deps.inForeground() && !rt.device.documentStorage.moving) {
        const deps = { store: rt.documentStore, index: rt.search, pageTexts: pageTextsOf(rt), clock: rt.deps.clock, budgetMs: INDEX_SLICE_MS };
        if ((await updateSearchIndex(deps)).pending === 0) break;
      }
    } catch (error) {
      rt.deps.onError?.(error, "search");
    } finally {
      rt.indexing = null;
    }
  })();
  return rt.indexing;
}

export async function searchFiles(rt: Runtime, query: string): Promise<DocumentSearch> {
  const result = await searchDocuments(rt.documentStore, rt.search, query);
  if (result.kind === "too-short") return result;
  const hits = result.hits.flatMap((hit) => {
    const file = rt.documents.file(hit.documentId);
    return file ? [{ file, titleMatch: hit.titleMatch, pages: hit.pages, pageCount: hit.pageCount }] : [];
  });
  return { kind: "ok", hits, more: result.more, complete: result.complete, corrected: result.corrected, unindexed: result.unindexed };
}

/**
 * Builds the documents view again with the current catalog. A build started after it replaces this one's, and one that
 * lands after the profile's programme changed builds again instead: a landed view is always the current catalog's.
 */
export async function refreshDocumentsView(rt: Runtime): Promise<void> {
  const build = ++rt.documentsBuild;
  const catalog = rt.catalog;
  const done = buildDocumentsView(rt, build, catalog).finally(() => {
    if (rt.documentsBuilding?.build === build) rt.documentsBuilding = null;
  });
  rt.documentsBuilding = { build, catalog, done };
  await done;
}

async function buildDocumentsView(rt: Runtime, build: number, catalog: ProgrammeCatalog): Promise<void> {
  const [view, groups, memberships] = await Promise.all([
    buildDocumentsSnapshot(rt.documentStore, rt.deps.files, rt.downloading, berlinToday(rt.deps.clock)),
    myIliasGroups(rt.documentStore, catalog),
    iliasMemberships(rt.documentStore, catalog),
  ]);
  if (build !== rt.documentsBuild) return;
  if (catalog !== rt.catalog) {
    await refreshDocumentsView(rt);
    return;
  }
  rt.documents = view.snapshot;
  rt.documentPaths = view.paths;
  // The same groups keep their identity, so the timetable isn't rebuilt on every view of a running sync.
  if (JSON.stringify(groups) !== JSON.stringify(rt.iliasGroups)) rt.iliasGroups = groups;
  if (JSON.stringify(memberships) !== JSON.stringify(rt.iliasMemberships)) rt.iliasMemberships = memberships;
  rt.viewCatalog = catalog;
}

/**
 * The catalog of the profile's programme or degree made of parts (`catalogOf`), after a write here or a merge from another device: a new one reads the ILIAS groups'
 * modules again (`myIliasGroups` reads titles with it), so a group "M13 …" a WiWi catalog left without one gets PIR-M13. It
 * returns once a view built with that catalog has landed, so the action publishes and plans its reminders with it. A build
 * another action starts meanwhile (a sync's progress, a tap) replaces any started before it, so this waits for the newest
 * build when that one reads the catalog and starts one only when none does: two changes at once that each built until their
 * own build landed would replace each other's builds forever. Before the launch's first view there is nothing to build
 * again: that one builds again itself if it read another catalog. A build that fails is reported, not thrown: the profile is
 * written by then, so the action still publishes, plans its reminders and widgets, refreshes after the first start, and a
 * merge still says what it merged; the next follow, or any view build that lands, puts the groups right.
 */
export async function followProgramme(rt: Runtime): Promise<void> {
  rt.catalog = catalogOf(rt.user.profile);
  try {
    while (rt.viewCatalog !== null && rt.viewCatalog !== rt.catalog) {
      const newest = rt.documentsBuilding;
      await (newest?.catalog === rt.catalog ? newest.done : refreshDocumentsView(rt));
    }
  } catch (error) {
    rt.deps.onError?.(error, "documents");
  }
}

/**
 * The files' check a launch left for later because it couldn't see the folder (`adoptContainer`), and the same check for a folder
 * other than the one the files were last checked in (Android: the student picked another one): before a document sync, which
 * counts a missing file as deleted by the student, so a file the folder doesn't hold downloads again instead.
 */
async function settleContainer(rt: Runtime): Promise<void> {
  if (rt.containerUnchecked) await adoptContainer(rt);
  const folder = await rt.deps.deviceMarker?.folder?.();
  if (!folder || folder === rt.device.checkedFolder) return;
  await recoverAfterRestore(rt.documentStore, rt.deps.files, rt.deps.clock);
  await setDevice(rt, "checkedFolder", folder);
}

export async function runSync(
  rt: Runtime,
  client: IliasClient,
  budgetMs: number,
  onProgress?: (progress: SyncProgress) => void,
  signal: AbortSignal | null = null,
): Promise<SyncReport> {
  await settleContainer(rt);
  return syncDocuments({
    signal,
    client,
    store: rt.documentStore,
    fs: rt.deps.files,
    pageTexts: pageTextsOf(rt),
    clock: rt.deps.clock,
    catalog: rt.catalog,
    budget: { ms: budgetMs },
    ...(onProgress ? { onProgress } : {}),
  });
}

/** One file the student tapped; the outcome is for a toast. */
export async function downloadOne(rt: Runtime, client: IliasClient, id: string): Promise<DownloadOutcome> {
  if (rt.device.documentStorage.moving) return "busy";
  rt.downloading = new Set([...rt.downloading, id]);
  await refreshDocumentsView(rt);
  rt.changed();
  try {
    return outcomeOfDownload(await downloadDocument(id, { client, store: rt.documentStore, fs: rt.deps.files, pageTexts: pageTextsOf(rt), clock: rt.deps.clock, catalog: rt.catalog }));
  } finally {
    const rest = new Set(rt.downloading);
    rest.delete(id);
    rt.downloading = rest;
    await refreshDocumentsView(rt);
    rt.changed();
  }
}

/** How long a tap waits for a file iOS evicted from iCloud Drive before QuickLook or the share sheet. */
const OPEN_WAIT_MS = 30_000;

/** Before QuickLook or the share sheet: a file iOS evicted from iCloud Drive downloads from iCloud first. */
export async function prepareFile(rt: Runtime, id: string): Promise<PreparedFile> {
  if (rt.device.documentStorage.moving) return "pending";
  const path = rt.documentPaths.get(id);
  return path ? preparePath(rt, path) : "missing";
}

/** The same for a file by its path: the student's own files have no row. */
export async function preparePath(rt: Runtime, path: string): Promise<PreparedFile> {
  if (rt.device.documentStorage.moving) return "pending";
  const state = await rt.deps.files.ensureLocal(path, OPEN_WAIT_MS);
  return state === "local" ? "ready" : state;
}

export async function markDocumentsSeen(rt: Runtime, ids: readonly string[]): Promise<void> {
  await markSeen(rt.documentStore, ids, rt.deps.clock);
  await refreshDocumentsView(rt);
}

export async function markChangesSeen(rt: Runtime, ids: readonly string[]): Promise<void> {
  await markSeenInStore(rt.documentStore, ids);
  await refreshDocumentsView(rt);
}
