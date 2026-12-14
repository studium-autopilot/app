/**
 * When to come back. ILIAS sends neither ETag nor Last-Modified and folders show no change date, so an unchanged folder can only
 * be skipped by not asking: a container is revisited 1 h after a change, and the interval doubles while it stays unchanged, up to
 * a day in an active course and 7 days in a quiet one. The roots of active courses are fetched every run (`sync.ts`).
 */
import { toDayNumber } from "@studium-autopilot/core";
import type { DocumentStore } from "./store";
import type { DocumentTree } from "./tree";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

/**
 * Revisit intervals. A weekly upload into a quiet folder of a running course shows up within hours with a one-day cap; with the
 * 7-day cap it showed up about 3.6 days late (visits at 1, 3, 7 … 127 and then 255 h after the last change).
 */
export const REVISIT = { minMs: HOUR_MS, activeMaxMs: DAY_MS, quietMaxMs: 7 * DAY_MS } as const;

/**
 * A course is active while its newest file (by ILIAS's change date) or a change the crawl saw after the course's first complete
 * listing is younger than this. "Meine Kurse und Gruppen" groups by location by default, not by semester (measured 09.11.2026),
 * so this is what tells a running course from an old one, also for a student who installs the app in a later semester.
 */
export const ACTIVE_WINDOW_MS = 60 * DAY_MS;

/** Interval and due time after an `ok` listing. */
export function nextRevisit(previousIntervalMs: number | null, changed: boolean, now: number, maxMs: number): { intervalMs: number; nextVisitAt: number } {
  const intervalMs = changed || previousIntervalMs === null ? REVISIT.minMs : Math.min(maxMs, Math.max(REVISIT.minMs, previousIntervalMs * 2));
  return { intervalMs, nextVisitAt: now + intervalMs };
}

/**
 * Ids of the active courses. A course still in its first crawl counts as active; one without any dated file (only content-page
 * files, or none yet) counts from when it was first seen.
 */
export function activeCourses(tree: DocumentTree, now: number): Set<string> {
  const latest = new Map<string, number>();
  const note = (courseId: string, at: number) => {
    if (at > (latest.get(courseId) ?? Number.NEGATIVE_INFINITY)) latest.set(courseId, at);
  };
  for (const document of tree.documents.values()) {
    if (document.modifiedDate) note(document.courseId, toDayNumber(document.modifiedDate) * DAY_MS);
  }
  for (const course of tree.courses.values()) if (!latest.has(course.refId)) note(course.refId, course.firstSeenAt);
  for (const container of tree.containers.values()) {
    const completeAt = tree.courses.get(container.courseId)?.completeAt ?? null;
    if (completeAt !== null && container.changedAt !== null && container.changedAt > completeAt) note(container.courseId, container.changedAt);
  }
  const active = new Set<string>();
  for (const course of tree.courses.values()) {
    if (course.completeAt === null || now - (latest.get(course.refId) ?? Number.NEGATIVE_INFINITY) < ACTIVE_WINDOW_MS) active.add(course.refId);
  }
  return active;
}

/** `baseMs`, doubling with every failure in a row, capped. */
export function backoffDelay(failures: number, baseMs: number, maxMs: number): number {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, Math.min(30, failures - 1)));
}

/** A listing that failed (unknown page, no access): try again later without touching what is known. */
export const listingRetryDelay = (failures: number) => backoffDelay(failures, 15 * 60_000, DAY_MS);

/** A file that failed to download: retry, but don't spend every run on it. */
export const downloadRetryDelay = (failures: number) => backoffDelay(failures, HOUR_MS, 7 * DAY_MS);

/**
 * How long to stay away after ILIAS answered 429/5xx: its Retry-After (at least a minute, at most a day), else 15 min doubling
 * with every such run in a row, at most 6 h.
 */
export function unavailableDelay(retryAfterSeconds: number | null, runsInARow: number): number {
  if (retryAfterSeconds !== null) return Math.min(DAY_MS, Math.max(60_000, retryAfterSeconds * 1000));
  return backoffDelay(runsInARow, 15 * 60_000, 6 * HOUR_MS);
}

/** Stores the backoff after 429/5xx (shared by sync runs and taps) and returns until when it holds. */
export async function recordUnavailable(store: DocumentStore, now: number, retryAfterSeconds: number | null): Promise<number> {
  const runs = (await store.syncState()).unavailableRuns + 1;
  return holdBack(store, now, retryAfterSeconds, runs);
}

/**
 * Stores the backoff of the `runs`-th 429/5xx run in a row, never shortening one already stored nor lowering its count. A sync writes it the moment a
 * piece meets a 429/5xx (a run killed while the others finish keeps it) and again when it ends, and counts as one run.
 */
export async function holdBack(store: DocumentStore, now: number, retryAfterSeconds: number | null, runs: number): Promise<number> {
  const state = await store.syncState();
  // A tap that met a 429/5xx while the sync ran counted one more already: never counted back.
  const counted = Math.max(state.unavailableRuns, runs);
  const until = Math.max(state.backoffUntil ?? 0, now + unavailableDelay(retryAfterSeconds, counted));
  await store.putSyncState({ ...state, backoffUntil: until, unavailableRuns: counted });
  return until;
}
