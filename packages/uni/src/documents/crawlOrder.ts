/**
 * The order of a sync run's work (`sync.ts`): what to fetch next, the moment a place is free. Active courses' roots every run
 * (within 60 % of the budget), then groups' roots, the containers never listed yet, the download queue, then containers that are
 * due (within that share those that keep changing, then the longest due, active courses before quiet ones, quiet courses' roots
 * included). A listing's page videos come first, while their token holds, then the folders the student opened (`attention.ts`).
 *
 * Listings run at once with listings and downloads with downloads, never a listing beside a download: a listing can rename, move,
 * replace or remove the very document a download is about to place, or take its folder away. When the next piece is of the other
 * kind, no more is taken until the running ones are done.
 */
import type { Clock } from "@studium-autopilot/core";
import type { AbortSignalLike } from "../http/transport";
import { isLively, nextOpened, type Attention } from "./attention";
import { AUTO_DOWNLOAD_MAX_BYTES, type RunStop } from "./download";
import { isVisitable } from "./reconcile";
import { REVISIT } from "./schedule";
import { isGone, type DocumentTree } from "./tree";
import type { ContainerRow, CourseRow, DocumentRow } from "./types";

/** Why a run takes no more work, when that isn't a piece's own stop. */
export type CrawlEnd = { reason: "budget" } | { reason: "aborted" };

/** What the order reads and keeps of a run. */
export interface CrawlState {
  tree: DocumentTree;
  attention?: Attention;
  /** When the folders of today's modules are due (`dueForToday`), as the crawl began. */
  dueToday: ReadonlyMap<string, number>;
  fileMaxBytes?: () => number;
  clock: Clock;
  signal: AbortSignalLike | null;
  budget: { ms: number };
  startedAt: number;
  deadline: number;
  /** Containers listed or being listed in this run. */
  visited: Set<string>;
  /** Page videos listed in this run: only their URLs carry a valid token. */
  freshVideos: Set<string>;
  skippedRoots: number;
  /** Courses with recent changes (`activeCourses`): roots every run, revisits at least daily. */
  active: Set<string>;
  /** Pages and files fetched at once. */
  width: number;
  downloading: Set<string>;
  /**
   * Documents a tap was loading as their turn came: this run leaves them to it. Its tree still says they are to load, so without
   * this the same one would be next again at once, and again.
   */
  elsewhere: Set<string>;
  /** Listings in flight. */
  listing: number;
  /** Root types past `ROOTS_SHARE`: their remaining roots wait for the next run. */
  rootsClosed: Set<"crs" | "grp">;
  /** The groups' roots are still to come and not counted yet: the run lists more than it knows (`toList` at least 1). */
  groupsAhead: boolean;
  /** Each container's `nextVisitAt` as the crawl began (`isDue`). */
  scheduled: Map<string, number>;
  ended: CrawlEnd | null;
  /** The first stop a piece met (`runStops.ts`): nothing more is taken after it. */
  stopped: RunStop | null;
}

/** Room left for one listing (a page plus at most two content-tab hops). */
export const PAGE_RESERVE_MS = 2_000;
const DOWNLOAD_RESERVE_MS = 3_000;
/** A cautious mobile rate, to start a download only when it can finish within the budget. */
const ASSUMED_BYTES_PER_SECOND = 1_000_000;
/** The part of the budget the active roots, then the folders that keep changing may go first in; the rest is the others'. */
const ROOTS_SHARE = 0.6;

export const remaining = (run: CrawlState) => run.deadline - run.clock.now();

const shareLeft = (run: CrawlState) => run.clock.now() - run.startedAt <= ROOTS_SHARE * run.budget.ms;

/**
 * The next root of an active course, every run: one request finds new sessions' material, new folders and files at the top. When
 * they alone would eat the budget (many courses, a slow network), they stop at 60 % of it so the rest of the tree still makes
 * progress; the least recently listed come first, so the next run picks up the skipped ones. Quiet courses' roots wait until they
 * are due.
 */
function nextRoot(run: CrawlState, type: "crs" | "grp"): ContainerRow | null {
  const roots = rootsToList(run, type);
  if (roots.length > 0 && !shareLeft(run)) {
    run.skippedRoots += roots.length;
    run.rootsClosed.add(type);
    return null;
  }
  return roots[0]?.root ?? null;
}

/** Active courses' roots of `type` this run still means to list, least recently listed first. */
function rootsToList(run: CrawlState, type: "crs" | "grp"): { course: CourseRow; root: ContainerRow }[] {
  if (run.rootsClosed.has(type)) return [];
  return [...run.tree.courses.values()]
    .filter((course) => course.type === type && course.removedAt === null && run.active.has(course.refId))
    .map((course) => ({ course, root: run.tree.containers.get(course.refId) }))
    .filter(
      (entry): entry is { course: CourseRow; root: ContainerRow } =>
        entry.root !== undefined && entry.root.parentId === null && !run.visited.has(entry.root.id),
    )
    .sort((a, b) => (a.root.listedAt ?? 0) - (b.root.listedAt ?? 0) || a.course.position - b.course.position);
}

/** The biggest file this run loads now. A file of unknown size counts as the biggest: it waits for a network without a limit. */
const maxBytes = (run: CrawlState) =>
  Math.min(AUTO_DOWNLOAD_MAX_BYTES, run.fileMaxBytes?.() ?? Number.POSITIVE_INFINITY);

function wantsDownload(run: CrawlState, document: DocumentRow, now: number, max: number): boolean {
  if (document.removedAt !== null || document.deletedAt !== null || document.oversize) return false;
  if (run.elsewhere.has(document.id)) return false;
  // None at all with a limit of 0, also none ILIAS lists as "0 B".
  if (max <= 0 || (document.size ?? AUTO_DOWNLOAD_MAX_BYTES) > max) return false;
  if (document.type === "mob" && !run.freshVideos.has(document.id)) return false; // its token expired
  const outdated = document.file === "local" && document.fileListing !== document.listing;
  // A fresh page video's retry counts as it comes: only this run's link loads it, the next run may not list its page.
  const retryBy = run.freshVideos.has(document.id) ? run.clock.now() : now;
  return (
    (document.file === "remote" || outdated) && document.retryAt <= retryBy && !isGone(run.tree, document.parentId)
  );
}

/** Active courses first, then the memberships page order. */
function byCoursePriority(run: CrawlState): (courseId: string) => number {
  return (courseId) => {
    const course = run.tree.courses.get(courseId);
    return course ? (run.active.has(courseId) ? 0 : 1_000_000) + course.position : Number.MAX_SAFE_INTEGER;
  };
}

/**
 * A retry time passing while the run goes waits for the next run, as a revisit does (`isDue`): the downloads' total holds. What is
 * left at the end counts as of then (`sync.ts` › finish).
 */
export function downloadQueue(run: CrawlState, now = run.startedAt): DocumentRow[] {
  const priority = byCoursePriority(run);
  const max = maxBytes(run);
  return [...run.tree.documents.values()]
    .filter((document) => wantsDownload(run, document, now, max))
    .sort(
      (a, b) => priority(a.courseId) - priority(b.courseId) || b.firstSeenAt - a.firstSeenAt || a.position - b.position,
    );
}

/** Which files the next download may be: any, only page videos listed in this run, or only files of a folder it listed. */
type Pick = "any" | "fresh video" | "listed now";

/** The next download that fits into the remaining budget (smaller files may still fit after a large one didn't). */
function nextDownload(run: CrawlState, pick: Pick): DocumentRow | null {
  for (const document of downloadQueue(run)) {
    if (run.downloading.has(document.id)) continue;
    if (pick === "fresh video" && !run.freshVideos.has(document.id)) continue;
    if (pick === "listed now" && !run.visited.has(document.parentId)) continue;
    const expectedMs =
      DOWNLOAD_RESERVE_MS + ((document.size ?? AUTO_DOWNLOAD_MAX_BYTES) / ASSUMED_BYTES_PER_SECOND) * 1000;
    if (remaining(run) >= expectedMs) return document;
  }
  return null;
}

/**
 * A lively folder of a module with a class today is due every few minutes (`dueForToday`), also in a course that counts as quiet
 * because all its files are old. In an active course a container is due a day after its last listing at the latest, also with a
 * longer interval stored earlier. A failing one waits for its retry, or once its last good listing is a day old it would be
 * asked on every run.
 */
function dueAt(run: CrawlState, row: ContainerRow): number {
  if (row.failures > 0 || row.listedAt === null) return row.nextVisitAt;
  const due = Math.min(row.nextVisitAt, run.dueToday.get(row.id) ?? row.nextVisitAt);
  return run.active.has(row.courseId) ? Math.min(due, row.listedAt + REVISIT.activeMaxMs) : due;
}

/**
 * Containers to list now; active courses' roots aren't among them, `nextRoot` takes those every run. Never listed first, then
 * those that keep changing (the morning's new file is most likely in one), only within their share of the budget, then the longest due, active courses before quiet ones: ordered by course, the revisits of the courses higher up in "Meine Kurse
 * und Gruppen" take every short run, and a lower course's folders go unread for days (S110 showed 3 of its 58 files on
 * 12.11.2026).
 */
export function dueContainers(run: CrawlState): ContainerRow[] {
  const priority = byCoursePriority(run);
  const now = run.clock.now();
  const livelyFirst = shareLeft(run);
  const rank = (row: ContainerRow) =>
    (row.listedAt === null ? 0 : livelyFirst && isLively(row, now) ? 2 : 4) + (run.active.has(row.courseId) ? 0 : 1);
  return [...run.tree.containers.values()]
    .filter(isDue(run))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        dueAt(run, a) - dueAt(run, b) ||
        priority(a.courseId) - priority(b.courseId) ||
        a.position - b.position,
    );
}

/**
 * A schedule from before the crawl counts as it stood at the run's start: a revisit that comes due while the run goes waits for the
 * next run, so a listing once done stays done and the downloads' total holds (`SyncProgress.toList`). A due time this run set (a
 * folder it found, one that came back) counts as it comes.
 */
function isDue(run: CrawlState, asOfNow = false): (row: ContainerRow) => boolean {
  const now = run.clock.now();
  return (row) =>
    (row.parentId !== null || !run.active.has(row.courseId)) &&
    !run.visited.has(row.id) &&
    isVisitable(row) &&
    dueAt(run, row) <= (asOfNow || run.scheduled.get(row.id) !== row.nextVisitAt ? now : run.startedAt) &&
    !isGone(run.tree, row.id);
}

export const dueCount = (run: CrawlState, asOfNow = false) =>
  [...run.tree.containers.values()].filter(isDue(run, asOfNow)).length;

/**
 * Pages the run still means to read, as far as it knows now (`SyncProgress.toList`): listings in flight, the active roots and the
 * due containers. A long run can still find a folder due later (a revisit's or a retry's time passing), so 0 is what the run knows
 * now, not a promise.
 */
export function pagesToList(run: CrawlState): number {
  const groups = run.groupsAhead ? 1 : rootsToList(run, "grp").length;
  return run.listing + rootsToList(run, "crs").length + groups + dueCount(run);
}

/** Downloads running or waiting (`SyncProgress.queued`): with `downloaded`, a total that holds while files load at once. */
export function downloadsLeft(run: CrawlState): number {
  return downloadQueue(run).filter((document) => !run.downloading.has(document.id)).length + run.downloading.size;
}

export type Work = { kind: "list"; row: ContainerRow } | { kind: "download"; document: DocumentRow };

/** A listing, when the budget still has room for one; else no more work is taken. */
function listingOf(run: CrawlState, row: ContainerRow | null): Work | null {
  if (!row) return null;
  if (remaining(run) >= PAGE_RESERVE_MS) return { kind: "list", row };
  run.ended = { reason: "budget" };
  return null;
}

/**
 * What a run is at: "courses" and "rest" one after the other, or "opened" alone, for a folder opened while no sync runs.
 */
export type Phase = "courses" | "rest" | "opened";

/**
 * The next piece of work. "opened": the folders the student opened, before anything else in every phase, and their files.
 * "courses": active courses' roots (groups are placed only once those are read). "rest": active groups'
 * roots, containers never listed, the download queue, then containers that are due. Containers never listed come before the
 * download queue: a row for every file ILIAS has matters more than a download (a tap fetches one), and a queue of lecture videos
 * must not keep the rest of the tree unread. A first sync lists the tree, then downloads.
 */
export function take(run: CrawlState, phase: Phase): Work | null {
  if (run.ended || run.stopped) return null;
  if (run.signal?.aborted) {
    run.ended = { reason: "aborted" };
    return null;
  }
  const work = next(run, phase);
  if (work && (work.kind === "list" ? run.downloading.size > 0 : run.listing > 0)) return null;
  return work;
}

function next(run: CrawlState, phase: Phase): Work | null {
  const video = nextDownload(run, "fresh video");
  if (video) return { kind: "download", document: video };
  const opened = run.attention && nextOpened(run.tree, run.attention.opened, run.visited, run.clock.now());
  if (opened) return listingOf(run, opened);
  if (phase === "opened") {
    const file = nextDownload(run, "listed now");
    return file && { kind: "download", document: file };
  }
  if (phase === "courses") return listingOf(run, nextRoot(run, "crs"));
  const first = dueContainers(run)[0] ?? null;
  const unlisted = nextRoot(run, "grp") ?? (first?.listedAt === null ? first : null);
  if (unlisted) return listingOf(run, unlisted);
  const document = nextDownload(run, "any");
  if (document) return { kind: "download", document };
  return listingOf(run, first);
}
