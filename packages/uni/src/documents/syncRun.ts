/** Per-container listing and per-file download execution helpers for document sync. */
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

import { type RunQueue } from "../alma/session";

import { isUniError, noAnswerOf } from "../errors";
import { readFailed } from "../html/read";
import { again, type AgainDeps } from "./again";
import type { AbortSignalLike } from "../http/transport";
import { containerTarget, type IliasClient } from "../ilias/client";
import type { ContainerListing } from "../ilias/listing";
import { isKnownItemType } from "../ilias/objectType";
import { type Turns } from "./atOnce";
import { downloadsLeft, pagesToList, type CrawlEnd, type CrawlState } from "./crawlOrder";

import { AUTO_DOWNLOAD_MAX_BYTES, downloadFile, type DownloadResult, type RunStop } from "./download";

import { applyLayout } from "./layout";

import { ownListingDescription } from "./description";
import type { Placing } from "./placing";
import { applyListing, CHANGES_COMPARABLE_SINCE, LISTING_VERSION, PAGE_DESCRIPTIONS_SINCE } from "./reconcile";

import { countAdded, countNewVersion, countProblem, countRemoved, countUnknownType, type SyncReport } from "./report";
import { noteStop, type RunStops } from "./runStops";
import { listingRetryDelay, nextRevisit, REVISIT } from "./schedule";
import { shownRows } from "./shownRows";

import { noteText, watchesChanges } from "./textChanges";
import { isGone, saveContainer } from "./tree";
import type { ContainerRow, DocumentRow, ListingProblem } from "./types";

import type { SyncDeps } from "./sync";

export type Stop = RunStop | CrawlEnd;

export interface Run extends SyncDeps, CrawlState, RunStops {
  signal: AbortSignalLike | null;
  report: SyncReport;
  placing: Placing;
  /** `placing.local`: the changes to the tree, the files and the store, one at a time. */
  local: RunQueue;
  /**
   * What each page says, applied in the order the pages were asked for: a slower answer asked first (a parent, or the folder a
   * file was just moved out of) is never overtaken by a newer answer about the same objects.
   */
  listingTurns: Turns;
}

/** Transport errors: some end the run, the rest count as a problem of this listing. */
export function thrownStop(error: unknown): RunStop | ListingProblem {
  if (!isUniError(error)) throw error;
  if (error.kind === "aborted") return { reason: "aborted" };
  const noAnswer = noAnswerOf(error);
  if (noAnswer) return { reason: noAnswer };
  return error.kind === "blocked-host" ? "blocked-host" : "unknown";
}

/** A failed listing keeps everything known and only delays the next visit. */
export async function listingFailed(run: Run, id: string, problem: ListingProblem): Promise<null> {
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
 * returned at once, not in its turn, so no new piece is taken after it; its turn passes empty.
 */
export async function listOne(run: Run, container: ContainerRow): Promise<Stop | null> {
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

/** Trying again within this run: once ILIAS answered it, and until something ends it. */
const retrying = (run: Run): AgainDeps => ({
  ...(run.sleep ? { sleep: run.sleep } : {}),
  signal: run.signal,
  worthIt: () => run.report.listed > 0 && run.stopped === null && run.signal?.aborted !== true,
});

/** A page's outcome: a stop that ends the run, or what to do with the page in its turn. */
export type Read = { stop: Stop } | { apply: () => Promise<null> };

export async function readOne(run: Run, container: ContainerRow): Promise<Read> {
  let read: Awaited<ReturnType<IliasClient["container"]>>;
  try {
    const target = containerTarget(container);
    read = target
      ? await again(retrying(run), () => run.client.container(target, run.signal))
      : readFailed("unknown", "id");
  } catch (error) {
    const stop = thrownStop(error);
    if (typeof stop !== "string") return { stop };
    return { apply: () => listingFailed(run, container.id, stop) };
  }
  if (read.kind === "login") return { stop: { reason: "login", attempt: null } };
  if (read.kind === "login-failed") return { stop: { reason: "login", attempt: read.attempt } };
  if (read.kind === "unavailable")
    return { stop: { reason: "unavailable", status: read.status, retryAfterSeconds: read.retryAfterSeconds } };
  if (read.kind !== "ok") {
    const problem = read.kind;
    return { apply: () => listingFailed(run, container.id, problem) };
  }
  const listing = read.value;
  return { apply: () => applyRead(run, container.id, listing) };
}

/** What one `ok` listing says, recorded. */
export async function applyRead(run: Run, id: string, listing: ContainerListing): Promise<null> {
  const container = run.tree.containers.get(id);
  // Gone while its page was read (its parent's listing, read at the same time, no longer has it): nothing it says counts.
  if (!container || isGone(run.tree, id)) return null;
  const now = run.clock.now();
  run.report.listed++;

  // Decided before the listing changes anything: whether this container is past its baseline.
  const note = watchesChanges(run.tree, container, CHANGES_COMPARABLE_SINCE) ? { store: run.store, now } : null;
  const before = shownRows(run.tree, container.id);
  const result = await applyListing(
    { fs: run.fs, store: run.store, tree: run.tree, now, catalog: run.catalog },
    container,
    listing.items,
  );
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
  const text = (page: unknown, below: string | null) => JSON.stringify([page, below]);
  if (
    result.changed ||
    fresh.listedAt === null ||
    before !== shownRows(run.tree, container.id) ||
    text(fresh.page, fresh.description) !== text(listing.page, description)
  )
    run.report.changed++;
  await saveContainer(run.store, run.tree, {
    ...fresh,
    ...schedule,
    listedAt: now,
    changedAt: result.changed ? now : fresh.changedAt,
    failures: 0,
    problem: null,
    page: listing.page,
    description,
    pageDescription,
    listingVersion: LISTING_VERSION,
  });
  // Until a course was crawled completely once, what it reveals is the first sync, not news.
  const firstSync = (run.tree.courses.get(fresh.courseId)?.completeAt ?? null) === null;
  countAdded(run.report, run.tree, fresh.courseId, result.added.length, firstSync);
  countRemoved(run.report, run.tree, fresh.courseId, result.removed.length);
  if (result.layoutChanged)
    await applyLayout({ fs: run.fs, store: run.store, tree: run.tree, catalog: run.catalog, now });
  for (const video of result.freshVideos) run.freshVideos.add(video);
  return null;
}

/** Tells the app how far the run is (`SyncProgress`); without a listener nothing is counted (`?.()` skips the arguments). */
export const tell = (run: Run): void =>
  run.onProgress?.({
    listed: run.report.listed,
    toList: pagesToList(run),
    downloaded: run.report.downloaded,
    queued: downloadsLeft(run),
  });

export async function downloadOne(run: Run, document: DocumentRow): Promise<RunStop | null> {
  let result: DownloadResult;
  try {
    const halt = { note: (stop: RunStop) => noteStop(run, stop), stopped: () => run.stopped };
    result = await downloadFile({ ...run, halt, again: retrying(run) }, document.id, AUTO_DOWNLOAD_MAX_BYTES);
  } finally {
    run.downloading.delete(document.id);
  }
  if (result.kind === "stopped") return result.stop;
  if (result.kind === "busy") run.elsewhere.add(document.id);
  if (result.kind === "failed") countProblem(run.report.problems.downloads, result.problem);
  if (result.kind === "downloaded") {
    run.report.downloaded++;
    if (result.newVersion) countNewVersion(run.report, run.tree, document.id, result.newVersion);
  }
  tell(run);
  return null;
}
