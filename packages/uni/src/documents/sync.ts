/**
 * One sync run within a time budget (a background task gets about 25 s). Order: memberships, the roots of every active course
 * (within 60 % of the budget), groups of their own, the containers never listed yet, the download queue, then containers that
 * are due (the longest due first, active courses before quiet ones, quiet courses' roots included), each followed by the
 * downloads it found. Everything is written as it happens, so a run that is cut off loses nothing and the next one continues.
 *
 * A run ends early on 429/5xx (with a backoff), on a failed login, offline, outside the university network without eduVPN or
 * aborted; none of these, nor an unrecognised page, ever marks anything removed or a course complete.
 */
import type { Clock, ProgrammeCatalog } from "@studium-autopilot/core";
import { isUniError, noAnswerOf } from "../errors";
import { readFailed } from "../html/read";
import type { AbortSignalLike } from "../http/transport";
import { containerTarget, type IliasClient } from "../ilias/client";
import { isKnownItemType } from "../ilias/objectType";
import { saveGroups } from "./courseInfo";
import { AUTO_DOWNLOAD_MAX_BYTES, DOWNLOAD_LEASE_MS, downloadFile, type RunStop } from "./download";
import type { FileSystem, PageTexts } from "./fileSystem";
import { applyCourses, applyLayout, placeGroups } from "./layout";
import { checkLocalFiles, recoverDownloads } from "./localFiles";
import { ownListingDescription } from "./description";
import { applyListing, CHANGES_COMPARABLE_SINCE, isVisitable, LISTING_VERSION, PAGE_DESCRIPTIONS_SINCE, settleFormerRoots } from "./reconcile";
import { finishMove } from "./relocate";
import { countAdded, countNewVersion, countProblem, countRemoved, countUnknownType, emptyReport, type SyncReport, type SyncStop } from "./report";
import { activeCourses, listingRetryDelay, nextRevisit, recordUnavailable, REVISIT } from "./schedule";
import type { DocumentStore } from "./store";
import { noteText, watchesChanges } from "./textChanges";
import { isGone, loadTree, saveContainer, saveCourse, type DocumentTree } from "./tree";
import type { ContainerRow, CourseRow, DocumentRow, ListingProblem } from "./types";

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
  /** Downloads waiting right now, for "Lade 3 von 12". */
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
}

/** Room left for one listing (a page plus at most two content-tab hops). */
const PAGE_RESERVE_MS = 2_000;
const DOWNLOAD_RESERVE_MS = 3_000;
/** A cautious mobile rate, to start a download only when it can finish within the budget. */
const ASSUMED_BYTES_PER_SECOND = 1_000_000;
const ROOTS_SHARE = 0.6;

/** Why a run ends early, before it becomes the report's `SyncStop`. */
type Stop = RunStop | { reason: "budget" };

interface Run extends SyncDeps {
  tree: DocumentTree;
  signal: AbortSignalLike | null;
  startedAt: number;
  deadline: number;
  report: SyncReport;
  visited: Set<string>;
  /** Page videos listed in this run: only their URLs carry a valid token. */
  freshVideos: Set<string>;
  skippedRoots: number;
  /** Roots `listRoots` still means to list in this pass (`toList`). */
  rootsLeft: number;
  /** The groups' roots are still to come and not counted yet: the run lists more than it knows (`toList` at least 1). */
  groupsAhead: boolean;
  /** Each container's `nextVisitAt` as the crawl began (`isDue`). */
  scheduled: Map<string, number>;
  /** Courses with recent changes (`activeCourses`): roots every run, revisits at least daily. */
  active: Set<string>;
}

const remaining = (run: Run) => run.deadline - run.clock.now();

/** Transport errors: some end the run, the rest count as a problem of this listing. */
function thrownStop(error: unknown): RunStop | ListingProblem {
  if (!isUniError(error)) throw error;
  if (error.kind === "aborted") return { reason: "aborted" };
  const noAnswer = noAnswerOf(error);
  if (noAnswer) return { reason: noAnswer };
  return error.kind === "blocked-host" ? "blocked-host" : "unknown";
}

/** A failed listing keeps everything known and only delays the next visit. */
async function listingFailed(run: Run, container: ContainerRow, problem: ListingProblem): Promise<null> {
  const failures = container.failures + 1;
  const nextVisitAt = run.clock.now() + listingRetryDelay(failures);
  await saveContainer(run.store, run.tree, { ...container, failures, nextVisitAt, problem });
  countProblem(run.report.problems.listings, problem);
  return null;
}

/** Lists one container and records the outcome; a returned stop ends the run. */
async function listOne(run: Run, container: ContainerRow): Promise<Stop | null> {
  run.visited.add(container.id);
  let read: Awaited<ReturnType<IliasClient["container"]>>;
  try {
    const target = containerTarget(container);
    read = target ? await run.client.container(target, run.signal) : readFailed("unknown", "id");
  } catch (error) {
    const stop = thrownStop(error);
    if (typeof stop !== "string") return stop;
    return listingFailed(run, container, stop);
  }
  const now = run.clock.now();
  if (read.kind === "login") return { reason: "login", attempt: null };
  if (read.kind === "login-failed") return { reason: "login", attempt: read.attempt };
  if (read.kind === "unavailable") return { reason: "unavailable", status: read.status, retryAfterSeconds: read.retryAfterSeconds };
  if (read.kind !== "ok") return listingFailed(run, container, read.kind);
  run.report.listed++;

  // Decided before the listing changes anything: whether this container is past its baseline.
  const note = watchesChanges(run.tree, container, CHANGES_COMPARABLE_SINCE) ? { store: run.store, now } : null;
  const result = await applyListing({ fs: run.fs, store: run.store, tree: run.tree, now, catalog: run.catalog }, container, read.value.items);
  const fresh = run.tree.containers.get(container.id) ?? container;
  const maxMs = run.active.has(fresh.courseId) ? REVISIT.activeMaxMs : REVISIT.quietMaxMs;
  const schedule = nextRevisit(fresh.listedAt === null ? null : fresh.intervalMs, result.changed, now, maxMs);
  for (const item of read.value.items) if (!isKnownItemType(item.type)) countUnknownType(run.report, item.type);
  await noteText(note, "page", fresh.id, fresh.courseId, fresh.page, read.value.page);
  // A course root's description is its course row's; every other container keeps the full text its own page shows.
  const pageDescription = read.value.description;
  const description = fresh.parentId === null ? fresh.description : ownListingDescription(fresh, pageDescription);
  const describes = container.listingVersion >= PAGE_DESCRIPTIONS_SINCE ? note : null;
  await noteText(describes, "description", fresh.id, fresh.courseId, fresh.description, description);
  await saveContainer(run.store, run.tree, {
    ...fresh, ...schedule, listedAt: now, changedAt: result.changed ? now : fresh.changedAt, failures: 0, problem: null, page: read.value.page,
    description, pageDescription, listingVersion: LISTING_VERSION,
  });
  // Until a course was crawled completely once, what it reveals is the first sync, not news.
  const firstSync = (run.tree.courses.get(fresh.courseId)?.completeAt ?? null) === null;
  countAdded(run.report, run.tree, fresh.courseId, result.added.length, firstSync);
  countRemoved(run.report, run.tree, fresh.courseId, result.removed.length);
  if (result.layoutChanged) await applyLayout({ fs: run.fs, store: run.store, tree: run.tree, catalog: run.catalog, now });
  for (const id of result.freshVideos) run.freshVideos.add(id);
  // Told once its folders and files are known, the fresh videos too (they join the queue only now).
  tell(run);
  if (result.freshVideos.length === 0) return null;
  return drain(run, new Set(result.freshVideos));
}

/**
 * The roots of active courses, every run: one request finds new sessions' material, new folders and files at the top. When they
 * alone would eat the budget (many courses, a slow network), they stop at 60 % of it so the rest of the tree still makes progress;
 * the least recently listed come first, so the next run picks up the skipped ones. Quiet courses' roots wait until they are due.
 */
async function listRoots(run: Run, type: "crs" | "grp"): Promise<Stop | null> {
  const roots = [...run.tree.courses.values()]
    .filter((course) => course.type === type && course.removedAt === null && run.active.has(course.refId))
    .map((course) => ({ course, root: run.tree.containers.get(course.refId) }))
    .filter((entry): entry is { course: CourseRow; root: ContainerRow } =>
      entry.root !== undefined && entry.root.parentId === null && !run.visited.has(entry.root.id))
    .sort((a, b) => (a.root.listedAt ?? 0) - (b.root.listedAt ?? 0) || a.course.position - b.course.position);
  run.rootsLeft = roots.length;
  if (type === "grp") run.groupsAhead = false;
  try {
    for (const { root } of roots) {
      run.rootsLeft--;
      if (run.clock.now() - run.startedAt > ROOTS_SHARE * run.budget.ms) {
        run.skippedRoots++;
        continue;
      }
      if (remaining(run) < PAGE_RESERVE_MS) return { reason: "budget" };
      const stop = await listOne(run, root);
      if (stop) return stop;
    }
    return null;
  } finally {
    run.rootsLeft = 0;
  }
}

function wantsDownload(run: Run, document: DocumentRow, now: number): boolean {
  if (document.removedAt !== null || document.deletedAt !== null || document.oversize) return false;
  if (document.size !== null && document.size > AUTO_DOWNLOAD_MAX_BYTES) return false;
  if (document.type === "mob" && !run.freshVideos.has(document.id)) return false; // its token expired
  const outdated = document.file === "local" && document.fileListing !== document.listing;
  // A fresh page video's retry counts as it comes: only this run's link loads it, the next run may not list its page.
  const retryBy = run.freshVideos.has(document.id) ? run.clock.now() : now;
  return (document.file === "remote" || outdated) && document.retryAt <= retryBy && !isGone(run.tree, document.parentId);
}

/** Active courses first, then the memberships page order. */
function byCoursePriority(run: Run): (courseId: string) => number {
  return (courseId) => {
    const course = run.tree.courses.get(courseId);
    return course ? (run.active.has(courseId) ? 0 : 1_000_000) + course.position : Number.MAX_SAFE_INTEGER;
  };
}

/**
 * A retry time passing while the run goes waits for the next run, as a revisit does (`isDue`): the downloads' total holds. What is
 * left at the end counts as of then (`finish`).
 */
function downloadQueue(run: Run, now = run.startedAt): DocumentRow[] {
  const priority = byCoursePriority(run);
  return [...run.tree.documents.values()]
    .filter((document) => wantsDownload(run, document, now))
    .sort((a, b) => priority(a.courseId) - priority(b.courseId) || b.firstSeenAt - a.firstSeenAt || a.position - b.position);
}

/**
 * Downloads what is queued (or only `only`) and fits into the remaining budget; smaller files may still fit after a large one
 * didn't.
 */
async function drain(run: Run, only: ReadonlySet<string> | null = null): Promise<RunStop | null> {
  const queue = downloadQueue(run).filter((document) => !only || only.has(document.id));
  // Told before the first download, so its count shows while it loads (after a listing that found nothing to list, for one).
  if (queue.length > 0) tell(run, only ? undefined : queue.length);
  for (const [index, document] of queue.entries()) {
    if (run.signal?.aborted) return { reason: "aborted" };
    const expectedMs = DOWNLOAD_RESERVE_MS + ((document.size ?? AUTO_DOWNLOAD_MAX_BYTES) / ASSUMED_BYTES_PER_SECOND) * 1000;
    if (remaining(run) < expectedMs) continue;
    const result = await downloadFile(run, document.id, AUTO_DOWNLOAD_MAX_BYTES);
    if (result.kind === "stopped") return result.stop;
    if (result.kind === "failed") countProblem(run.report.problems.downloads, result.problem);
    if (result.kind === "downloaded") {
      run.report.downloaded++;
      if (result.newVersion) countNewVersion(run.report, run.tree, document.id, result.newVersion);
    }
    // A drain of a listing's fresh videos alone tells the whole queue: its own rest would shrink the downloads' total.
    tell(run, only ? undefined : queue.length - index - 1);
  }
  return null;
}

/**
 * In an active course a container is due a day after its last listing at the latest, also with a longer interval stored earlier;
 * a failing one waits for its retry, or once its last good listing is a day old it would be asked on every run.
 */
function dueAt(run: Run, row: ContainerRow): number {
  const capped = run.active.has(row.courseId) && row.failures === 0;
  return capped && row.listedAt !== null ? Math.min(row.nextVisitAt, row.listedAt + REVISIT.activeMaxMs) : row.nextVisitAt;
}

/**
 * Containers to list now; active courses' roots aren't among them, `listRoots` takes those every run. Never listed first, then
 * the longest due, active courses before quiet ones: ordered by course, the revisits of the courses higher up in "Meine Kurse
 * und Gruppen" take every short run, and a lower course's folders go unread for days (S110 showed 3 of its 58 files on
 * 12.11.2026).
 */
function dueContainers(run: Run): ContainerRow[] {
  const priority = byCoursePriority(run);
  const rank = (row: ContainerRow) => (row.listedAt === null ? 0 : 2) + (run.active.has(row.courseId) ? 0 : 1);
  return [...run.tree.containers.values()]
    .filter(isDue(run))
    .sort((a, b) => rank(a) - rank(b) || dueAt(run, a) - dueAt(run, b) || priority(a.courseId) - priority(b.courseId) ||
      a.position - b.position);
}

/**
 * A schedule from before the crawl counts as it stood at the run's start: a revisit that comes due while the run goes waits for the
 * next run, so a listing once done stays done and the downloads' total holds (`SyncProgress.toList`). A due time this run set (a
 * folder it found, one that came back) counts as it comes.
 */
function isDue(run: Run, asOfNow = false): (row: ContainerRow) => boolean {
  const now = run.clock.now();
  return (row) => (row.parentId !== null || !run.active.has(row.courseId)) && !run.visited.has(row.id) && isVisitable(row) &&
    dueAt(run, row) <= (asOfNow || run.scheduled.get(row.id) !== row.nextVisitAt ? now : run.startedAt) && !isGone(run.tree, row.id);
}

const dueCount = (run: Run, asOfNow = false) => [...run.tree.containers.values()].filter(isDue(run, asOfNow)).length;

/**
 * Tells the app how far the run is (`SyncProgress`); `queued` is the download queue's rest while one drains. A long run can still
 * find a folder due later (a revisit's or a retry's time passing), so `toList` 0 is what the run knows now, not a promise.
 */
function tell(run: Run, queued?: number): void {
  if (!run.onProgress) return;
  const toList = run.rootsLeft + (run.groupsAhead ? 1 : 0) + dueCount(run);
  run.onProgress({ listed: run.report.listed, toList, downloaded: run.report.downloaded, queued: queued ?? downloadQueue(run).length });
}

/**
 * Containers never listed come before the download queue: a row for every file ILIAS has matters more than a download (a tap
 * fetches one), and a queue of lecture videos must not keep the rest of the tree unread. A first sync lists the tree, then
 * downloads.
 */
async function discover(run: Run): Promise<Stop | null> {
  for (let next = dueContainers(run)[0]; next && next.listedAt === null; next = dueContainers(run)[0]) {
    if (remaining(run) < PAGE_RESERVE_MS) return { reason: "budget" };
    const stop = await listOne(run, next);
    if (stop) return stop;
  }
  return null;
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
  const courseStop = await listRoots(run, "crs");
  if (courseStop) return courseStop;
  if (memberships.kind === "ok") {
    run.report.removedCourses += await placeGroups(layoutDeps, memberships.value.groups, memberships.value.courses.length);
    await saveGroups(run.store, memberships.value.groups);
    run.active = activeCourses(run.tree, run.startedAt);
  }
  const groupStop = (await listRoots(run, "grp")) ?? (await discover(run)) ?? (await drain(run));
  if (groupStop) return groupStop;
  for (let next = dueContainers(run)[0]; next; next = dueContainers(run)[0]) {
    if (remaining(run) < PAGE_RESERVE_MS) return { reason: "budget" };
    const stop = (await listOne(run, next)) ?? (await drain(run));
    if (stop) return stop;
  }
  return null;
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
  run.report.pending = { containers: dueCount(run, true) + run.skippedRoots, downloads: downloadQueue(run, run.clock.now()).length };
  if (stop?.reason === "unavailable") {
    const until = await recordUnavailable(run.store, now, stop.retryAfterSeconds);
    return { ...run.report, stop: { reason: "unavailable", status: stop.status, until }, finishedAt: now };
  }
  const left = run.report.pending.containers > 0 || run.report.pending.downloads > 0;
  const reported: SyncStop | null = stop ?? (left ? { reason: "budget" } : null);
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
    freshVideos: new Set(), skippedRoots: 0, rootsLeft: 0, groupsAhead: true, scheduled: new Map(), active: new Set(),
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
  return finish(run, await crawl(run));
}
