/**
 * One sync run within a time budget (a background task gets about 25 s). Order: memberships, the roots of every active course
 * (within 60 % of the budget), groups of their own, the containers never listed yet, the download queue, then containers that
 * are due (the longest due first, active courses before quiet ones, quiet courses' roots included), each followed by the
 * downloads it found. Everything is written as it happens, so a run that is cut off loses nothing and the next one continues.
 *
 * Pages and files are fetched as many at once as the ILIAS throttle lets through (`THROTTLE.ilias.parallel`), each taken in that
 * order the moment a place is free (`crawlOrder.ts`). What the pages say is applied one at a time in the order they were asked
 * for (`Run.listingTurns`), as one page after the other would, and where files go one at a time too (`Run.local`), so the tree,
 * the files and the store never change under each other.
 *
 * A run ends early on 429/5xx (with a backoff), on a failed login, offline, outside the university network without eduVPN or
 * aborted; none of these, nor an unrecognised page, ever marks anything removed or a course complete.
 */
import type { Clock, ProgrammeCatalog } from "@studium-autopilot/core";
import { THROTTLE } from "../config";

import type { Sleep } from "../http/throttle";
import type { AbortSignalLike } from "../http/transport";
import { type IliasClient } from "../ilias/client";

import { atOnce, createTurns } from "./atOnce";
import { dueForToday, type Attention } from "./attention";
import { downloadQueue, dueCount, PAGE_RESERVE_MS, remaining, take, type Phase, type Work } from "./crawlOrder";
import { saveGroups } from "./courseInfo";
import { AUTO_DOWNLOAD_MAX_BYTES, DOWNLOAD_LEASE_MS } from "./download";
import type { Transfers } from "./transfers";
import type { FileSystem, PageTexts } from "./fileSystem";
import { applyCourses, applyLayout, placeGroups } from "./layout";
import { checkLocalFiles, recoverDownloads } from "./localFiles";

import { createPlacing, type Placing } from "./placing";
import { isVisitable, LISTING_VERSION, settleFormerRoots } from "./reconcile";
import { finishMove } from "./relocate";
import { countProblem, emptyReport, type SyncReport, type SyncStop } from "./report";
import { holdRunBack, noteStop } from "./runStops";
import { activeCourses } from "./schedule";
import type { DocumentStore } from "./store";

import { isGone, loadTree, saveContainer, saveCourse, type DocumentTree } from "./tree";

export interface SyncBudget {
  /** Milliseconds this run may use, measured with `clock`. */
  ms: number;
}

export interface SyncProgress {
  listed: number;
  /**
   * Pages this run still means to read, as far as it knows now: a listing can find folders it didn't know. With `listed`, how far
   * the run is; 0 once it only downloads, so the downloads' total holds from then on.
   */
  toList: number;
  downloaded: number;
  /** Downloads loading or waiting right now, for "Lade 3 von 12". */
  queued: number;
}

export interface SyncDeps {
  client: IliasClient;
  store: DocumentStore;
  fs: FileSystem;
  pageTexts: PageTexts;
  clock: Clock;
  catalog: ProgrammeCatalog;
  budget: SyncBudget;
  signal?: AbortSignalLike | null;
  /** What the student looks at or needs next (`attention.ts`). */
  attention?: Attention;
  /** The biggest file to load over the network the device uses now; asked for every file, as that can change while a run goes. */
  fileMaxBytes?: () => number;
  /**
   * Asked once more right before a file of this size starts, where the system answers only after a moment: on false the file waits, and
   * `fileMaxBytes` says so too from then on.
   */
  mayLoad?: (bytes: number) => Promise<boolean>;
  /** Reads only the folders the student opened, and loads their files: a page or two, for a folder opened while no sync runs. */
  openedOnly?: boolean;
  /** For trying a broken connection again (`again.ts`); without it a run ends at the first one. */
  sleep?: Sleep;
  /** The app's one queue and tree for changes to the files and their rows, shared with the taps. */
  placing?: Placing;
  /** Downloads running anywhere in the app, by document: a tap joins the sync's, and the sync leaves a tap's alone. */
  transfers?: Transfers;
  onProgress?: (progress: SyncProgress) => void;
  /** Pages and files fetched at once; default the ILIAS throttle's `parallel`. */
  parallel?: number;
}

/** Why a run ends early, before it becomes the report's `SyncStop`. */
import { downloadOne, listOne, tell, thrownStop, type Run, type Stop } from "./syncRun";

async function doWork(run: Run, work: Work): Promise<Stop | null> {
  const stop = await doPiece(run, work);
  if (stop) void noteStop(run, stop);
  if (stop?.reason === "unavailable") await run.holding;
  return stop;
}

async function doPiece(run: Run, work: Work): Promise<Stop | null> {
  if (work.kind === "download") {
    const { id, size } = work.document;
    if (!run.mayLoad || (await run.mayLoad(size ?? AUTO_DOWNLOAD_MAX_BYTES))) return downloadOne(run, work.document);
    run.downloading.delete(id);
    return null;
  }
  let stop: Stop | null;
  try {
    stop = await listOne(run, work.row);
  } finally {
    run.listing--;
  }
  // Told once its folders and files are known, its fresh videos too, and before a download takes its place (the count shows while
  // the first file loads). A stop is no progress: `doWork` records it and the run ends, as one page after the other did.
  if (!stop) tell(run);
  return stop;
}

async function inTurn(run: Run, phase: Phase): Promise<Stop | null> {
  const takeOne = () => {
    const work = take(run, phase);
    if (work?.kind === "download") run.downloading.add(work.document.id);
    if (work?.kind === "list") {
      run.visited.add(work.row.id);
      run.listing++;
    }
    return work;
  };
  const stop = await atOnce<Work, Stop>(run.width, takeOne, (work) => doWork(run, work));
  return stop ?? run.ended;
}

async function crawl(run: Run): Promise<Stop | null> {
  if (remaining(run) < PAGE_RESERVE_MS) return { reason: "budget" };
  if (run.openedOnly) {
    run.active = activeCourses(run.tree, run.startedAt);
    return inTurn(run, "opened");
  }
  const layoutDeps = { fs: run.fs, store: run.store, tree: run.tree, catalog: run.catalog, now: run.startedAt };
  let memberships: Awaited<ReturnType<IliasClient["memberships"]>>;
  try {
    memberships = await run.client.memberships(run.signal, run.catalog);
  } catch (error) {
    const stop = thrownStop(error);
    if (typeof stop !== "string") return stop;
    memberships = { kind: "unknown", signature: "" };
  }
  if (memberships.kind === "ok") run.report.listed++;
  if (memberships.kind === "login") return { reason: "login", attempt: null };
  if (memberships.kind === "login-failed") return { reason: "login", attempt: memberships.attempt };
  if (memberships.kind === "unavailable") {
    return { reason: "unavailable", status: memberships.status, retryAfterSeconds: memberships.retryAfterSeconds };
  }
  // Without an `ok` page the known courses are crawled as they are; none is marked as left.
  if (memberships.kind !== "ok") countProblem(run.report.problems.listings, memberships.kind);
  else {
    const { courses } = memberships.value;
    run.report.removedCourses += await run.local(() => applyCourses(layoutDeps, courses));
  }
  run.active = activeCourses(run.tree, run.startedAt);
  // The first page read: ILIAS answers and the login holds (the app's sync note turns from waiting to a share).
  if (memberships.kind === "ok") tell(run);
  const courseStop = await inTurn(run, "courses");
  if (courseStop) return courseStop;
  if (memberships.kind === "ok") {
    const { groups, courses } = memberships.value;
    run.report.removedCourses += await run.local(() => placeGroups(layoutDeps, groups, courses.length));
    await saveGroups(run.store, memberships.value.groups);
    run.active = activeCourses(run.tree, run.startedAt);
  }
  run.groupsAhead = false;
  // The groups are counted now: told before the next piece starts, so a download that comes next shows its count while it loads.
  tell(run);
  return inTurn(run, "rest");
}

/**
 * A container that failed this often in a row (a page the readers don't know, such as a tile view) no longer holds its course in
 * the first sync, or one such folder would keep the course's files from ever being news.
 */
const GIVE_UP_FAILURES = 3;

/** Makes every container due once after `LISTING_VERSION` grew. */
async function relistOnce(store: DocumentStore, tree: DocumentTree, now: number): Promise<void> {
  if ((await store.syncState()).listingVersion >= LISTING_VERSION) return;
  for (const row of [...tree.containers.values()])
    if (row.nextVisitAt > now) await saveContainer(store, tree, { ...row, nextVisitAt: now });
  await store.updateSyncState((state) => ({ ...state, listingVersion: LISTING_VERSION }));
}

/** Every container the crawl would visit has been listed `ok` and isn't failing now, apart from those given up on. */
function courseComplete(tree: DocumentTree, courseId: string): boolean {
  for (const row of tree.containers.values()) {
    if (row.courseId !== courseId || !isVisitable(row) || isGone(tree, row.id) || row.failures >= GIVE_UP_FAILURES)
      continue;
    if (row.listedAt === null || row.failures > 0) return false;
  }
  return true;
}

async function finish(run: Run, stop: Stop | null): Promise<SyncReport> {
  const now = run.clock.now();
  await run.local(async () => {
    for (const course of [...run.tree.courses.values()]) {
      if (course.completeAt === null && course.removedAt === null && courseComplete(run.tree, course.refId)) {
        await saveCourse(run.store, run.tree, { ...course, completeAt: now });
      }
    }
  });
  // As of now, after the writes above: what came due while the run went is left, and a background round goes on for it.
  const end = run.clock.now();
  run.report.pending = {
    containers: dueCount(run, true) + run.skippedRoots,
    downloads: downloadQueue(run, end).length,
  };
  // Of the pieces' stops the first met, not the first returned (a 429's download may still clean up while a later login fails).
  const told = run.unreachable ?? run.stopped ?? stop;
  // Met before any piece ran (the memberships page): counted here.
  if (stop?.reason === "unavailable" && !run.unavailable.includes(stop)) run.unavailable.push(stop);
  const held = await holdRunBack(run);
  if (held) {
    const { until, answer } = held;
    const reported: SyncStop =
      told && told.reason !== "unavailable" ? told : { reason: "unavailable", status: answer.status, until };
    return { ...run.report, stop: reported, finishedAt: now };
  }
  const left = run.report.pending.containers > 0 || run.report.pending.downloads > 0;
  const other = told?.reason === "unavailable" ? null : told;
  const reported: SyncStop | null = other ?? (left ? { reason: "budget" } : null);
  // An opened folder's short run may ask ILIAS nothing at all (just read, gone, no connection): only a page it read shows that
  // ILIAS answers again, and until then the next 429/5xx still counts as one more in a row.
  if (!run.openedOnly || run.report.listed > 0)
    // Nor does an answer from before a tap beside this run met a 429/5xx: a pause that ends after this run began was asked for
    // while it went, or it would not have begun, and it stays with its count.
    await run.store.updateSyncState((state) =>
      state.backoffUntil !== null && state.backoffUntil > run.startedAt
        ? state
        : { ...state, backoffUntil: null, unavailableRuns: 0 },
    );
  return { ...run.report, stop: reported, finishedAt: now };
}

export async function syncDocuments(deps: SyncDeps): Promise<SyncReport> {
  const placing = deps.placing ?? createPlacing();
  try {
    return await syncOn(deps, placing);
  } finally {
    placing.tree = null;
  }
}

async function syncOn(deps: SyncDeps, placing: Placing): Promise<SyncReport> {
  const startedAt = deps.clock.now();
  const report = emptyReport(startedAt);
  const { local } = placing;
  // What a killed run left is put right also while ILIAS holds the app back: it touches only the student's files and rows. A move
  // first, so the missing-file check looks where the files are now; and before the layout, whose own moves would take its place.
  const files = await local(async () => {
    const found = { fs: deps.fs, store: deps.store, tree: await loadTree(deps.store), now: startedAt };
    placing.tree = found.tree;
    await recoverDownloads(found, startedAt - DOWNLOAD_LEASE_MS);
    await finishMove(found);
    return found;
  });
  const { tree } = files;
  const state = await deps.store.syncState();
  if (state.backoffUntil !== null && startedAt < state.backoffUntil) {
    return { ...report, stop: { reason: "backoff", until: state.backoffUntil } };
  }
  const run: Run = {
    ...deps,
    tree,
    signal: deps.signal ?? null,
    startedAt,
    deadline: startedAt + deps.budget.ms,
    report,
    visited: new Set(),
    freshVideos: new Set(),
    skippedRoots: 0,
    active: new Set(),
    placing,
    local,
    listingTurns: createTurns(),
    width: Math.max(1, Math.floor(deps.parallel ?? THROTTLE.ilias.parallel)),
    downloading: new Set(),
    elsewhere: new Set(),
    listing: 0,
    rootsClosed: new Set(),
    groupsAhead: true,
    scheduled: new Map(),
    dueToday: dueForToday(tree, deps.attention?.today ?? new Set(), startedAt),
    ended: null,
    stopped: null,
    unavailable: [],
    unreachable: null,
    registered: null,
    holding: null,
  };
  await local(async () => {
    await settleFormerRoots({ ...files, catalog: deps.catalog });
    await applyLayout({ ...files, catalog: deps.catalog });
    report.deletedByStudent = await checkLocalFiles(files);
    await relistOnce(deps.store, tree, startedAt);
  });
  for (const row of tree.containers.values()) run.scheduled.set(row.id, row.nextVisitAt);
  let stop: Stop | null;
  try {
    stop = await crawl(run);
  } catch (error) {
    // A 429/5xx a piece got still holds the next run back when another piece failed beside it (a storage error).
    await holdRunBack(run).catch(() => undefined);
    throw error;
  }
  return finish(run, stop);
}
