/**
 * The order of a sync run's work (`sync.ts`): what to fetch next, the moment a place is free. Active courses' roots every run
 * (within 60 % of the budget), then groups' roots, the containers never listed yet, the download queue, then containers that are
 * due (the longest due first, active courses before quiet ones, quiet courses' roots included). A listing's page videos come
 * first, while their token holds.
 *
 * Listings run at once with listings and downloads with downloads, never a listing beside a download: a listing can rename, move,
 * replace or remove the very document a download is about to place, or take its folder away. When the next piece is of the other
 * kind, no more is taken until the running ones are done.
 */
import type { Clock } from "@studium-autopilot/core";
import type { AbortSignalLike } from "../http/transport";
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
  /** Listings in flight. */
  listing: number;
  /** Root types past `ROOTS_SHARE`: their remaining roots wait for the next run. */
  rootsClosed: Set<"crs" | "grp">;
  ended: CrawlEnd | null;
  /** The first stop a piece met (no login, a 429/5xx, no network), the moment it met it: nothing more is taken after it. */
  stopped: RunStop | null;
}

/** Room left for one listing (a page plus at most two content-tab hops). */
export const PAGE_RESERVE_MS = 2_000;
const DOWNLOAD_RESERVE_MS = 3_000;
/** A cautious mobile rate, to start a download only when it can finish within the budget. */
const ASSUMED_BYTES_PER_SECOND = 1_000_000;
const ROOTS_SHARE = 0.6;

export const remaining = (run: CrawlState) => run.deadline - run.clock.now();

/**
 * The next root of an active course, every run: one request finds new sessions' material, new folders and files at the top. When
 * they alone would eat the budget (many courses, a slow network), they stop at 60 % of it so the rest of the tree still makes
 * progress; the least recently listed come first, so the next run picks up the skipped ones. Quiet courses' roots wait until they
 * are due.
 */
function nextRoot(run: CrawlState, type: "crs" | "grp"): ContainerRow | null {
  if (run.rootsClosed.has(type)) return null;
  const roots = [...run.tree.courses.values()]
    .filter((course) => course.type === type && course.removedAt === null && run.active.has(course.refId))
    .map((course) => ({ course, root: run.tree.containers.get(course.refId) }))
    .filter((entry): entry is { course: CourseRow; root: ContainerRow } =>
      entry.root !== undefined && entry.root.parentId === null && !run.visited.has(entry.root.id))
    .sort((a, b) => (a.root.listedAt ?? 0) - (b.root.listedAt ?? 0) || a.course.position - b.course.position);
  if (roots.length > 0 && run.clock.now() - run.startedAt > ROOTS_SHARE * run.budget.ms) {
    run.skippedRoots += roots.length;
    run.rootsClosed.add(type);
    return null;
  }
  return roots[0]?.root ?? null;
}

function wantsDownload(run: CrawlState, document: DocumentRow, now: number): boolean {
  if (document.removedAt !== null || document.deletedAt !== null || document.oversize) return false;
  if (document.size !== null && document.size > AUTO_DOWNLOAD_MAX_BYTES) return false;
  if (document.type === "mob" && !run.freshVideos.has(document.id)) return false; // its token expired
  const outdated = document.file === "local" && document.fileListing !== document.listing;
  return (document.file === "remote" || outdated) && document.retryAt <= now && !isGone(run.tree, document.parentId);
}

/** Active courses first, then the memberships page order. */
function byCoursePriority(run: CrawlState): (courseId: string) => number {
  return (courseId) => {
    const course = run.tree.courses.get(courseId);
    return course ? (run.active.has(courseId) ? 0 : 1_000_000) + course.position : Number.MAX_SAFE_INTEGER;
  };
}

export function downloadQueue(run: CrawlState): DocumentRow[] {
  const now = run.clock.now();
  const priority = byCoursePriority(run);
  return [...run.tree.documents.values()]
    .filter((document) => wantsDownload(run, document, now))
    .sort((a, b) => priority(a.courseId) - priority(b.courseId) || b.firstSeenAt - a.firstSeenAt || a.position - b.position);
}

/**
 * The next download that fits into the remaining budget (smaller files may still fit after a large one didn't); with `fresh`,
 * only page videos listed in this run.
 */
function nextDownload(run: CrawlState, fresh: boolean): DocumentRow | null {
  for (const document of downloadQueue(run)) {
    if (run.downloading.has(document.id) || (fresh && !run.freshVideos.has(document.id))) continue;
    const expectedMs = DOWNLOAD_RESERVE_MS + ((document.size ?? AUTO_DOWNLOAD_MAX_BYTES) / ASSUMED_BYTES_PER_SECOND) * 1000;
    if (remaining(run) >= expectedMs) return document;
  }
  return null;
}

/**
 * In an active course a container is due a day after its last listing at the latest, also with a longer interval stored earlier;
 * a failing one waits for its retry, or once its last good listing is a day old it would be asked on every run.
 */
function dueAt(run: CrawlState, row: ContainerRow): number {
  const capped = run.active.has(row.courseId) && row.failures === 0;
  return capped && row.listedAt !== null ? Math.min(row.nextVisitAt, row.listedAt + REVISIT.activeMaxMs) : row.nextVisitAt;
}

/**
 * Containers to list now; active courses' roots aren't among them, `nextRoot` takes those every run. Never listed first, then
 * the longest due, active courses before quiet ones: ordered by course, the revisits of the courses higher up in "Meine Kurse
 * und Gruppen" take every short run, and a lower course's folders go unread for days (S110 showed 3 of its 58 files on
 * 12.11.2026).
 */
export function dueContainers(run: CrawlState): ContainerRow[] {
  const now = run.clock.now();
  const priority = byCoursePriority(run);
  const rank = (row: ContainerRow) => (row.listedAt === null ? 0 : 2) + (run.active.has(row.courseId) ? 0 : 1);
  return [...run.tree.containers.values()]
    .filter((row) => (row.parentId !== null || !run.active.has(row.courseId)) && !run.visited.has(row.id) && isVisitable(row) &&
      dueAt(run, row) <= now && !isGone(run.tree, row.id))
    .sort((a, b) => rank(a) - rank(b) || dueAt(run, a) - dueAt(run, b) || priority(a.courseId) - priority(b.courseId) ||
      a.position - b.position);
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
 * The next piece of work. "courses": active courses' roots (groups are placed only once those are read). "rest": active groups'
 * roots, containers never listed, the download queue, then containers that are due. Containers never listed come before the
 * download queue: a row for every file ILIAS has matters more than a download (a tap fetches one), and a queue of lecture videos
 * must not keep the rest of the tree unread. A first sync lists the tree, then downloads.
 */
export function take(run: CrawlState, phase: "courses" | "rest"): Work | null {
  if (run.ended || run.stopped) return null;
  if (run.signal?.aborted) {
    run.ended = { reason: "aborted" };
    return null;
  }
  const work = next(run, phase);
  if (work && (work.kind === "list" ? run.downloading.size > 0 : run.listing > 0)) return null;
  return work;
}

function next(run: CrawlState, phase: "courses" | "rest"): Work | null {
  const video = nextDownload(run, true);
  if (video) return { kind: "download", document: video };
  if (phase === "courses") return listingOf(run, nextRoot(run, "crs"));
  const first = dueContainers(run)[0] ?? null;
  const unlisted = nextRoot(run, "grp") ?? (first?.listedAt === null ? first : null);
  if (unlisted) return listingOf(run, unlisted);
  const document = nextDownload(run, false);
  if (document) return { kind: "download", document };
  return listingOf(run, first);
}

