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
import { createRunQueue, type RunQueue } from "../alma/session";
import { THROTTLE } from "../config";
import { isUniError, noAnswerOf, type NoAnswer } from "../errors";
import { readFailed } from "../html/read";
import type { AbortSignalLike } from "../http/transport";
import { containerTarget, type IliasClient } from "../ilias/client";
import type { ContainerListing } from "../ilias/listing";
import { isKnownItemType } from "../ilias/objectType";
import { atOnce, createTurns, type Turns } from "./atOnce";
import {
  downloadQueue, downloadsLeft, dueCount, PAGE_RESERVE_MS, pagesToList, remaining, take, type CrawlEnd, type CrawlState, type Work,
} from "./crawlOrder";
import { saveGroups } from "./courseInfo";
import { AUTO_DOWNLOAD_MAX_BYTES, DOWNLOAD_LEASE_MS, downloadFile, type DownloadResult, type RunStop } from "./download";
import type { FileSystem, PageTexts } from "./fileSystem";
import { applyCourses, applyLayout, placeGroups } from "./layout";
import { checkLocalFiles, recoverDownloads } from "./localFiles";
import { ownListingDescription } from "./description";
import { applyListing, CHANGES_COMPARABLE_SINCE, isVisitable, LISTING_VERSION, PAGE_DESCRIPTIONS_SINCE, settleFormerRoots } from "./reconcile";
import { finishMove } from "./relocate";
import { countAdded, countNewVersion, countProblem, countRemoved, countUnknownType, emptyReport, type SyncReport, type SyncStop } from "./report";
import { activeCourses, holdBack, listingRetryDelay, nextRevisit, REVISIT, unavailableDelay } from "./schedule";
import type { DocumentStore } from "./store";
import { noteText, watchesChanges } from "./textChanges";
import { isGone, loadTree, saveContainer, saveCourse, type DocumentTree } from "./tree";
import type { ContainerRow, DocumentRow, ListingProblem } from "./types";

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
  onProgress?: (progress: SyncProgress) => void;
  /** Pages and files fetched at once; default the ILIAS throttle's `parallel`. */
  parallel?: number;
}

/** Why a run ends early, before it becomes the report's `SyncStop`. */
type Stop = RunStop | CrawlEnd;

interface Run extends SyncDeps, CrawlState {
  signal: AbortSignalLike | null;
  report: SyncReport;
  /** The downloads' changes to the tree, the files and the store, one at a time. */
  local: RunQueue;
  /**
   * What each page says, applied in the order the pages were asked for: a slower answer asked first (a parent, or the folder a
   * file was just moved out of) is never overtaken by a newer answer about the same objects.
   */
  listingTurns: Turns;
  /**
   * The 429/5xx answer any piece got whose backoff is the longest (by `unavailableDelay`, a missing Retry-After by its fallback):
   * it sets the backoff even when another piece stopped first (went offline, timed out) or threw, since pieces at once can each
   * meet a different end. The first stop is the one reported.
   */
  unavailable: Extract<RunStop, { reason: "unavailable" }> | null;
  /**
   * The first piece that found ILIAS out of reach (offline, eduVPN): reported over every other stop, whichever came first, since
   * the app closes ILIAS for the run on it.
   */
  unreachable: Extract<RunStop, { reason: NoAnswer }> | null;
  /** 429/5xx runs in a row before this one, for the fallback without a Retry-After. */
  unavailableRuns: number;
}

/** Transport errors: some end the run, the rest count as a problem of this listing. */
function thrownStop(error: unknown): RunStop | ListingProblem {
  if (!isUniError(error)) throw error;
  if (error.kind === "aborted") return { reason: "aborted" };
  const noAnswer = noAnswerOf(error);
  if (noAnswer) return { reason: noAnswer };
  return error.kind === "blocked-host" ? "blocked-host" : "unknown";
}

/** A failed listing keeps everything known and only delays the next visit. */
async function listingFailed(run: Run, id: string, problem: ListingProblem): Promise<null> {
  const container = run.tree.containers.get(id);
  if (!container) return null;
  const failures = container.failures + 1;
  const nextVisitAt = run.clock.now() + listingRetryDelay(failures);
  await saveContainer(run.store, run.tree, { ...container, failures, nextVisitAt, problem });
  countProblem(run.report.problems.listings, problem);
  return null;
}

/**
 * Lists one container: its page at once with other work, what it says in its turn. A stop (no login, a 429/5xx, no network) is
 * returned at once, not in its turn, so no new request starts after it; its turn passes empty.
 */
async function listOne(run: Run, container: ContainerRow): Promise<Stop | null> {
  run.visited.add(container.id);
  const turn = run.listingTurns();
  let next: Read;
  try {
    next = await readOne(run, container);
  } catch (error) {
    void turn(async () => null);
    throw error;
  }
  if ("stop" in next) {
    void turn(async () => null);
    return next.stop;
  }
  // In `local` too, with the backoff a stop writes at once (`doWork`), so neither overwrites the other's sync state.
  return turn(() => run.local(next.apply));
}

/** A page's outcome: a stop that ends the run, or what to do with the page in its turn. */
type Read = { stop: Stop } | { apply: () => Promise<null> };

async function readOne(run: Run, container: ContainerRow): Promise<Read> {
  let read: Awaited<ReturnType<IliasClient["container"]>>;
  try {
    const target = containerTarget(container);
    read = target ? await run.client.container(target, run.signal) : readFailed("unknown", "id");
  } catch (error) {
    const stop = thrownStop(error);
    if (typeof stop !== "string") return { stop };
    return { apply: () => listingFailed(run, container.id, stop) };
  }
  if (read.kind === "login") return { stop: { reason: "login", attempt: null } };
  if (read.kind === "login-failed") return { stop: { reason: "login", attempt: read.attempt } };
  if (read.kind === "unavailable") return { stop: { reason: "unavailable", status: read.status, retryAfterSeconds: read.retryAfterSeconds } };
  if (read.kind !== "ok") {
    const problem = read.kind;
    return { apply: () => listingFailed(run, container.id, problem) };
  }
  const listing = read.value;
  return { apply: () => applyRead(run, container.id, listing) };
}

/** What one `ok` listing says, recorded. */
async function applyRead(run: Run, id: string, listing: ContainerListing): Promise<null> {
  const container = run.tree.containers.get(id);
  // Gone while its page was read (its parent's listing, read at the same time, no longer has it): nothing it says counts.
  if (!container || isGone(run.tree, id)) return null;
  const now = run.clock.now();
  run.report.listed++;

  // Decided before the listing changes anything: whether this container is past its baseline.
  const note = watchesChanges(run.tree, container, CHANGES_COMPARABLE_SINCE) ? { store: run.store, now } : null;
  const result = await applyListing({ fs: run.fs, store: run.store, tree: run.tree, now, catalog: run.catalog }, container, listing.items);
  const fresh = run.tree.containers.get(container.id) ?? container;
  const maxMs = run.active.has(fresh.courseId) ? REVISIT.activeMaxMs : REVISIT.quietMaxMs;
  const schedule = nextRevisit(fresh.listedAt === null ? null : fresh.intervalMs, result.changed, now, maxMs);
  for (const item of listing.items) if (!isKnownItemType(item.type)) countUnknownType(run.report, item.type);
  await noteText(note, "page", fresh.id, fresh.courseId, fresh.page, listing.page);
  // A course root's description is its course row's; every other container keeps the full text its own page shows.
  const pageDescription = listing.description;
  const description = fresh.parentId === null ? fresh.description : ownListingDescription(fresh, pageDescription);
  const describes = container.listingVersion >= PAGE_DESCRIPTIONS_SINCE ? note : null;
  await noteText(describes, "description", fresh.id, fresh.courseId, fresh.description, description);
  await saveContainer(run.store, run.tree, {
    ...fresh, ...schedule, listedAt: now, changedAt: result.changed ? now : fresh.changedAt, failures: 0, problem: null, page: listing.page,
    description, pageDescription, listingVersion: LISTING_VERSION,
  });
  // Until a course was crawled completely once, what it reveals is the first sync, not news.
  const firstSync = (run.tree.courses.get(fresh.courseId)?.completeAt ?? null) === null;
  countAdded(run.report, run.tree, fresh.courseId, result.added.length, firstSync);
  countRemoved(run.report, run.tree, fresh.courseId, result.removed.length);
  if (result.layoutChanged) await applyLayout({ fs: run.fs, store: run.store, tree: run.tree, catalog: run.catalog, now });
  for (const video of result.freshVideos) run.freshVideos.add(video);
  return null;
}

/** Tells the app how far the run is (`SyncProgress`); without a listener nothing is counted (`?.()` skips the arguments). */
const tell = (run: Run): void =>
  run.onProgress?.({ listed: run.report.listed, toList: pagesToList(run), downloaded: run.report.downloaded, queued: downloadsLeft(run) });

async function downloadOne(run: Run, document: DocumentRow): Promise<RunStop | null> {
  let result: DownloadResult;
  try {
    const halt = { note: (stop: RunStop) => noteStop(run, stop), stopped: () => run.stopped };
    result = await downloadFile({ ...run, halt }, document.id, AUTO_DOWNLOAD_MAX_BYTES);
  } finally {
    run.downloading.delete(document.id);
  }
  if (result.kind === "stopped") return result.stop;
  if (result.kind === "failed") countProblem(run.report.problems.downloads, result.problem);
  if (result.kind === "downloaded") {
    run.report.downloaded++;
    if (result.newVersion) countNewVersion(run.report, run.tree, document.id, result.newVersion);
  }
  tell(run);
  return null;
}

/** A stop a piece met, the moment it met it: nothing more starts, and of the 429/5xx answers the one with the longest backoff counts. */
function noteStop(run: Run, stop: Stop): void {
  if (stop.reason === "budget") return;
  run.stopped ??= stop;
  if (stop.reason === "offline" || stop.reason === "vpn-required") run.unreachable ??= stop;
  if (stop.reason !== "unavailable") return;
  const delay = (answer: { retryAfterSeconds: number | null }) => unavailableDelay(answer.retryAfterSeconds, run.unavailableRuns + 1);
  if (!run.unavailable || delay(stop) > delay(run.unavailable)) run.unavailable = stop;
}

/** The run's backoff, stored now and again when it ends (`finish`), counted as one run. */
function holdRunBack(run: Run, unavailable: { retryAfterSeconds: number | null }): Promise<number> {
  return holdBack(run.store, run.clock.now(), unavailable.retryAfterSeconds, run.unavailableRuns + 1);
}

async function doWork(run: Run, work: Work): Promise<Stop | null> {
  const stop = await doPiece(run, work);
  if (stop) noteStop(run, stop);
  // Stored before the pieces still running finish: a run killed meanwhile (the app sent away) still holds the next one back.
  const unavailable = run.unavailable;
  if (stop?.reason === "unavailable" && unavailable) await run.local(() => holdRunBack(run, unavailable));
  return stop;
}

async function doPiece(run: Run, work: Work): Promise<Stop | null> {
  if (work.kind === "download") return downloadOne(run, work.document);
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

async function inTurn(run: Run, phase: "courses" | "rest"): Promise<Stop | null> {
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
  const layoutDeps = { fs: run.fs, store: run.store, tree: run.tree, catalog: run.catalog, now: run.startedAt };
  let memberships: Awaited<ReturnType<IliasClient["memberships"]>>;
  try {
    memberships = await run.client.memberships(run.signal);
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
  else run.report.removedCourses += await applyCourses(layoutDeps, memberships.value.courses);
  run.active = activeCourses(run.tree, run.startedAt);
  // The first page read: ILIAS answers and the login holds (the app's sync note turns from waiting to a share).
  if (memberships.kind === "ok") tell(run);
  const courseStop = await inTurn(run, "courses");
  if (courseStop) return courseStop;
  if (memberships.kind === "ok") {
    run.report.removedCourses += await placeGroups(layoutDeps, memberships.value.groups, memberships.value.courses.length);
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
  const state = await store.syncState();
  if (state.listingVersion >= LISTING_VERSION) return;
  for (const row of [...tree.containers.values()]) if (row.nextVisitAt > now) await saveContainer(store, tree, { ...row, nextVisitAt: now });
  await store.putSyncState({ ...state, listingVersion: LISTING_VERSION });
}

/** Every container the crawl would visit has been listed `ok` and isn't failing now, apart from those given up on. */
function courseComplete(tree: DocumentTree, courseId: string): boolean {
  for (const row of tree.containers.values()) {
    if (row.courseId !== courseId || !isVisitable(row) || isGone(tree, row.id) || row.failures >= GIVE_UP_FAILURES) continue;
    if (row.listedAt === null || row.failures > 0) return false;
  }
  return true;
}

async function finish(run: Run, stop: Stop | null): Promise<SyncReport> {
  const now = run.clock.now();
  for (const course of [...run.tree.courses.values()]) {
    if (course.completeAt === null && course.removedAt === null && courseComplete(run.tree, course.refId)) {
      await saveCourse(run.store, run.tree, { ...course, completeAt: now });
    }
  }
  // As of now, after the writes above: what came due while the run went is left, and a background round goes on for it.
  const end = run.clock.now();
  run.report.pending = { containers: dueCount(run, true) + run.skippedRoots, downloads: downloadQueue(run, end).length };
  const told = run.unreachable ?? stop;
  const unavailable = run.unavailable ?? (told?.reason === "unavailable" ? told : null);
  if (unavailable) {
    const until = await holdRunBack(run, unavailable);
    const reported: SyncStop = told && told.reason !== "unavailable" ? told : { reason: "unavailable", status: unavailable.status, until };
    return { ...run.report, stop: reported, finishedAt: now };
  }
  const left = run.report.pending.containers > 0 || run.report.pending.downloads > 0;
  const other = told?.reason === "unavailable" ? null : told;
  const reported: SyncStop | null = other ?? (left ? { reason: "budget" } : null);
  await run.store.putSyncState({ ...(await run.store.syncState()), backoffUntil: null, unavailableRuns: 0 });
  return { ...run.report, stop: reported, finishedAt: now };
}

export async function syncDocuments(deps: SyncDeps): Promise<SyncReport> {
  const startedAt = deps.clock.now();
  const report = emptyReport(startedAt);
  const state = await deps.store.syncState();
  if (state.backoffUntil !== null && startedAt < state.backoffUntil) {
    return { ...report, stop: { reason: "backoff", until: state.backoffUntil } };
  }
  const tree = await loadTree(deps.store);
  const run: Run = {
    ...deps, tree, signal: deps.signal ?? null, startedAt, deadline: startedAt + deps.budget.ms, report, visited: new Set(),
    freshVideos: new Set(), skippedRoots: 0, active: new Set(), local: createRunQueue(), listingTurns: createTurns(),
    width: Math.max(1, Math.floor(deps.parallel ?? THROTTLE.ilias.parallel)), downloading: new Set(), listing: 0, rootsClosed: new Set(),
    groupsAhead: true, scheduled: new Map(), ended: null, stopped: null, unavailable: null, unreachable: null,
    unavailableRuns: state.unavailableRuns,
  };
  const local = { fs: deps.fs, store: deps.store, tree, now: startedAt };
  await recoverDownloads(local, startedAt - DOWNLOAD_LEASE_MS);
  // A move a killed run left and the layout come first, so the missing-file check looks where the files are now. The move first:
  // the layout's own moves would take its place in the sync state.
  await finishMove(local);
  await settleFormerRoots({ ...local, catalog: deps.catalog });
  await applyLayout({ ...local, catalog: deps.catalog });
  report.deletedByStudent = await checkLocalFiles(local);
  await relistOnce(deps.store, tree, startedAt);
  for (const row of tree.containers.values()) run.scheduled.set(row.id, row.nextVisitAt);
  let stop: Stop | null;
  try {
    stop = await crawl(run);
  } catch (error) {
    // A 429/5xx a piece got still holds the next run back when another piece failed beside it (a storage error).
    if (run.unavailable) await holdRunBack(run, run.unavailable).catch(() => undefined);
    throw error;
  }
  return finish(run, stop);
}
