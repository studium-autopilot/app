/**
 * The Unterlagen side of the store: the document sync (packages/uni/src/documents) on the SQLite store and the app's file
 * system, taps that download one file, "seen", and the snapshot the screens read. The package builds the whole view from one read
 * of the store after every change; this maps it to the screens' rows, so `folder(id)` answers from memory. While the files move
 * between the device and iCloud Drive (`documentStorage.ts`), nothing here touches them.
 */
import {
  downloadDocument,
  finishMoveAfterLaunch,
  markChangesSeen as markSeenInStore,
  markSeen,
  iliasMemberships,
  myIliasGroups,
  recoverAfterRestore,
  searchDocuments,
  updateSearchIndex,
  syncDocuments,
  type IliasClient,
  type SyncProgress,
  type SyncReport,
} from "@studium-autopilot/uni";
import { berlinToday, catalogOf, type ModuleCode, type ProgrammeCatalog } from "@studium-autopilot/core";

import type { DocumentSearch, DownloadOutcome, PreparedFile } from "../state/documents";
import { fileLimit } from "./dataUse";
import { outcomeOfDownload } from "./problems";
import { setDevice, sleepFor, type Runtime } from "./runtime";
import { settleMirrorFolder } from "./mirror/push";
import { adoptDatabase, containerMarked } from "./sync/deviceId";

import { buildDocumentsSnapshot, pageTextsOf } from "./documentsView";
export { EMPTY_DOCUMENTS, buildDocumentsSnapshot, pageTextsOf } from "./documentsView";

/** What the files' folder doesn't hold is to be loaded again. In turn with a tap, which may be moving the file it loaded. */
export function checkFiles(rt: Runtime): ReturnType<typeof recoverAfterRestore> {
  return rt.docs.placing.local(() => recoverAfterRestore(rt.docs.store, rt.deps.files, rt.deps.clock));
}

/** At launch: what a kill in the middle of a move left (`finishMoveAfterLaunch`), if the files' folder can be read. */
export async function settleMove(rt: Runtime): Promise<void> {
  if (!(await rt.docs.store.syncState()).moving) return;
  if ((await rt.deps.deviceMarker?.folder?.()) !== null) await finishMoveAfterLaunch(rt.docs.store, rt.deps.files);
}

export async function adoptContainer(rt: Runtime): Promise<void> {
  const marker = rt.deps.deviceMarker;
  if (!marker || (await marker.present())) return;
  await adoptDatabase(rt);
  const folder = marker.folder ? await marker.folder() : undefined;
  rt.docs.containerUnchecked = folder === null;
  if (rt.docs.containerUnchecked) return;
  const { onDisk } = await checkFiles(rt);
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
  rt.docs.indexing ??= (async () => {
    try {
      while (rt.deps.inForeground() && !rt.device.documentStorage.moving) {
        const deps = {
          store: rt.docs.store,
          index: rt.docs.search,
          pageTexts: pageTextsOf(rt),
          clock: rt.deps.clock,
          budgetMs: INDEX_SLICE_MS,
          tried: rt.docs.indexTried,
        };
        if ((await updateSearchIndex(deps)).pending === 0) break;
      }
    } catch (error) {
      rt.deps.onError?.(error, "search");
    } finally {
      rt.docs.indexing = null;
    }
  })();
  return rt.docs.indexing;
}

export async function searchFiles(rt: Runtime, query: string): Promise<DocumentSearch> {
  const result = await searchDocuments(rt.docs.store, rt.docs.search, query);
  if (result.kind === "too-short") return result;
  const hits = result.hits.flatMap((hit) => {
    const file = rt.docs.snapshot.file(hit.documentId);
    return file ? [{ file, titleMatch: hit.titleMatch, pages: hit.pages, pageCount: hit.pageCount }] : [];
  });
  return {
    kind: "ok",
    hits,
    more: result.more,
    complete: result.complete,
    corrected: result.corrected,
    unindexed: result.unindexed,
  };
}

/**
 * Builds the documents view again with the current catalog. A build started after it replaces this one's, and one that
 * lands after the profile's programme changed builds again instead: a landed view is always the current catalog's.
 */
export async function refreshDocumentsView(rt: Runtime): Promise<void> {
  const build = ++rt.docs.build;
  const catalog = rt.catalog;
  const done = buildDocumentsView(rt, build, catalog).finally(() => {
    if (rt.docs.building?.build === build) rt.docs.building = null;
  });
  rt.docs.building = { build, catalog, done };
  await done;
}

async function buildDocumentsView(rt: Runtime, build: number, catalog: ProgrammeCatalog): Promise<void> {
  const [view, groups, memberships] = await Promise.all([
    buildDocumentsSnapshot(rt.docs.store, rt.deps.files, rt.docs.downloading, berlinToday(rt.deps.clock)),
    myIliasGroups(rt.docs.store, catalog),
    iliasMemberships(rt.docs.store, catalog),
  ]);
  if (build !== rt.docs.build) return;
  if (catalog !== rt.catalog) {
    await refreshDocumentsView(rt);
    return;
  }
  rt.docs.snapshot = view.snapshot;
  rt.docs.paths = view.paths;
  // The same groups keep their identity, so the timetable isn't rebuilt on every view of a running sync.
  if (JSON.stringify(groups) !== JSON.stringify(rt.docs.iliasGroups)) rt.docs.iliasGroups = groups;
  if (JSON.stringify(memberships) !== JSON.stringify(rt.docs.iliasMemberships)) rt.docs.iliasMemberships = memberships;
  rt.docs.viewCatalog = catalog;
}

/**
 * The catalog of the profile's programme, after a write here or a merge from another device: a new one reads the ILIAS groups'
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
    while (rt.docs.viewCatalog !== null && rt.docs.viewCatalog !== rt.catalog) {
      const newest = rt.docs.building;
      await (newest?.catalog === rt.catalog ? newest.done : refreshDocumentsView(rt));
    }
  } catch (error) {
    rt.deps.onError?.(error, "documents");
  }
}

/**
 * The files' check a launch left for later because it couldn't see the folder (`adoptContainer`), and the same check for a folder
 * other than the one the files were last checked in (Android: the student picked another one): before a document sync, which
 * counts a missing file as deleted by the student, so a file the folder doesn't hold downloads again instead. The screens follow
 * at once: until then a row would still open the file where it was, whatever comes of the sync.
 *
 * False while the folder can't be read, and then no sync may run: an SD card taken out, or the picked folder deleted or renamed
 * outside the app. Android keeps the grant of such a folder and only says that no file is there.
 */
export async function settleContainer(rt: Runtime): Promise<boolean> {
  let checked = rt.docs.containerUnchecked;
  if (checked) await adoptContainer(rt);
  if (rt.docs.containerUnchecked) return false;
  const folder = await rt.deps.deviceMarker?.folder?.();
  if (typeof folder === "string" && folder !== rt.device.checkedFolder) {
    await checkFiles(rt);
    await setDevice(rt, "checkedFolder", folder);
    checked = true;
  }
  await settleMirrorFolder(rt);
  if (checked) {
    await refreshDocumentsView(rt);
    rt.changed();
  }
  return folder !== null;
}

/** Ends a refresh's documents with the problem "folder-gone" (`refresh.ts`). */
export class FolderGoneError extends Error {
  override name = "FolderGoneError";
}

export async function runSync(
  rt: Runtime,
  client: IliasClient,
  budgetMs: number,
  onProgress?: (progress: SyncProgress) => void,
  signal: AbortSignal | null = null,
): Promise<SyncReport> {
  return rt.docs.syncs(async () => {
    // In turn with an opened folder's sync too: the check passes over a file that is loading.
    if (!(await settleContainer(rt))) throw new FolderGoneError();
    const run = { budget: { ms: budgetMs }, signal, ...(onProgress ? { onProgress } : {}) };
    return syncDocuments({ ...syncDeps(rt, client), ...run });
  });
}

/** Modules with a class today, by the student's own timetable data. */
function modulesToday(rt: Runtime): ReadonlySet<ModuleCode> {
  const today = berlinToday(rt.deps.clock);
  const codes = new Set<ModuleCode>();
  for (const { series, sessions } of [rt.reference.timetables.alma, rt.reference.timetables.central]) {
    const now = new Set(sessions.filter((session) => session.date === today).map((session) => session.seriesId));
    for (const one of series) if (one.moduleCode && now.has(one.id)) codes.add(one.moduleCode);
  }
  return codes;
}

export function syncDeps(rt: Runtime, client: IliasClient) {
  return {
    client,
    attention: { opened: rt.docs.opened, today: modulesToday(rt) },
    store: rt.docs.store,
    fs: rt.deps.files,
    pageTexts: pageTextsOf(rt),
    clock: rt.deps.clock,
    catalog: rt.catalog,
    sleep: sleepFor(rt),
    transfers: rt.docs.transfers,
    placing: rt.docs.placing,
    fileMaxBytes: () => fileLimit(rt.deps.dataUse?.() ?? "free"),
  };
}

/** One file the student tapped; the outcome is for a toast. */
export async function downloadOne(rt: Runtime, client: IliasClient, id: string): Promise<DownloadOutcome> {
  if (rt.device.documentStorage.moving) return "busy";
  rt.docs.downloading = new Set([...rt.docs.downloading, id]);
  await refreshDocumentsView(rt);
  rt.changed();
  try {
    return outcomeOfDownload(
      await downloadDocument(id, {
        client,
        store: rt.docs.store,
        fs: rt.deps.files,
        pageTexts: pageTextsOf(rt),
        clock: rt.deps.clock,
        catalog: rt.catalog,
        transfers: rt.docs.transfers,
        placing: rt.docs.placing,
      }),
    );
  } finally {
    const rest = new Set(rt.docs.downloading);
    rest.delete(id);
    rt.docs.downloading = rest;
    await refreshDocumentsView(rt);
    // A newer build (the running sync's) took this one's place, or a newer one that one's: the tap opens the file from the view, so it waits for the last.
    while (rt.docs.building) await rt.docs.building.done;
    rt.changed();
  }
}

/** How long a tap waits for a file iOS evicted from iCloud Drive before QuickLook or the share sheet. */
const OPEN_WAIT_MS = 30_000;

/** Before QuickLook or the share sheet: a file iOS evicted from iCloud Drive downloads from iCloud first. */
export async function prepareFile(rt: Runtime, id: string): Promise<PreparedFile> {
  if (rt.device.documentStorage.moving) return "pending";
  const path = rt.docs.paths.get(id);
  return path ? preparePath(rt, path) : "missing";
}

/** The same for a file by its path: the student's own files have no row. */
export async function preparePath(rt: Runtime, path: string): Promise<PreparedFile> {
  if (rt.device.documentStorage.moving) return "pending";
  const state = await rt.deps.files.ensureLocal(path, OPEN_WAIT_MS);
  return state === "local" ? "ready" : state;
}

export async function markDocumentsSeen(rt: Runtime, ids: readonly string[]): Promise<void> {
  await markSeen(rt.docs.store, ids, rt.deps.clock);
  await refreshDocumentsView(rt);
}

export async function markChangesSeen(rt: Runtime, ids: readonly string[]): Promise<void> {
  await markSeenInStore(rt.docs.store, ids);
  await refreshDocumentsView(rt);
}
