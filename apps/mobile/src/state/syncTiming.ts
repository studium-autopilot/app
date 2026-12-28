/**
 * How long each of a backend's syncs waits: after a change here, after another device's change, coming to the foreground, after one
 * that didn't get through, and while the live line is missing. `syncWork.ts` runs them.
 */
import type { SyncProblem } from "./store";
import type { LiveState } from "../services/sync/backend";

/** When a backend's syncs run. */
export interface SyncTiming {
  /** After a synced write: the student may change more at once (a few ticks), so the files are written once for all of them. */
  writeDelayMs: number;
  /** Later writes move the wait, but not past this long after the first; null: no limit. */
  maxWriteWaitMs: number | null;
  /** After another device's change: how long until this one looks, for changes that come one after the other. */
  changeDelayMs: number;
  /** Coming to the foreground syncs at most this often; 0: every time. */
  foregroundEveryMs: number;
  /**
   * A sync's reads end within this from its start, and what is left is read at the next sync, as in the background task: a slow
   * server that answers each read just inside its time limit would otherwise hold the one lock for every file's 20 s. Null: no
   * such end (iCloud's reads wait for downloads, each at most 20 s, and only the background task ends them).
   */
  readsWithinMs: number | null;
}

/** iCloud: writes cost nothing, so a sync follows a few seconds after the last change. */
export const ICLOUD_TIMING: SyncTiming = {
  writeDelayMs: 3_000,
  maxWriteWaitMs: null,
  changeDelayMs: 1_000,
  foregroundEveryMs: 0,
  readsWithinMs: null,
};
/**
 * Our relay: every write counts against the free plan (R0's measurements), so while no other device of the student's is open it
 * writes a minute after the last change and at most 15 minutes after the first: nobody waits for it, and a device that opens gets
 * what waits at once. With another one open it hurries (`hurried`). Going to the background still writes at once. A sync's listing and reads end within 45 s of its
 * start, however slowly the relay answers; the uploads after them keep their own limits (`relayBackend.ts`).
 */
export const RELAY_TIMING: SyncTiming = {
  writeDelayMs: 60_000,
  maxWriteWaitMs: 15 * 60_000,
  changeDelayMs: 200,
  foregroundEveryMs: 60_000,
  readsWithinMs: 45_000,
};

/**
 * A sync that didn't get through (offline, a file that didn't come, a refused write) is tried again after these waits, the last one
 * over and over, until one does: the student's change must not wait for their next edit or launch. A backend its server paused
 * answers from memory without a request, so a try costs nothing.
 */
export const RETRY_MS: readonly number[] = [5_000, 15_000, 60_000, 5 * 60_000, 15 * 60_000];
/** Problems only the student ends (this device removed, its key gone, a newer app needed): trying again changes nothing. */
export const STUDENTS_PROBLEMS: ReadonlySet<SyncProblem> = new Set<SyncProblem>(["removed", "no-key", "newer-app"]);

/**
 * The waits while another device is open, by how many hurried uploads the last hour had: single changes go at once, and an hour of
 * learning beside an open PC, whose every answer is a change, soon goes in batches. Nobody waits for those: leaving this device
 * sends the rest at once (`SyncWork.flush`). Every upload counts against the relay's day (docs/relay.md › Limits).
 */
const HURRIED: readonly { upTo: number; writeDelayMs: number; maxWriteWaitMs: number }[] = [
  { upTo: 8, writeDelayMs: 1_500, maxWriteWaitMs: 5_000 },
  { upTo: 16, writeDelayMs: 10_000, maxWriteWaitMs: 45_000 },
  { upTo: Infinity, writeDelayMs: 60_000, maxWriteWaitMs: 5 * 60_000 },
];
export const HURRIED_WITHIN_MS = 60 * 60_000;
/** Uploads kept back for the rest of the day: with fewer left, nothing hurries. */
export const UPLOADS_KEPT = 15;

/** `timing` while `live` says another device is open, `hurried` the times of the hurried uploads so far. */
export function hurriedTiming(
  timing: SyncTiming,
  live: LiveState,
  hurried: readonly number[],
  now: number,
): SyncTiming {
  if (live.others === 0 || (live.left !== null && live.left < UPLOADS_KEPT)) return timing;
  const recent = hurried.filter((at) => at <= now && now - at < HURRIED_WITHIN_MS).length;
  const { writeDelayMs, maxWriteWaitMs } = HURRIED.find(({ upTo }) => recent < upTo) ?? timing;
  return { ...timing, writeDelayMs, maxWriteWaitMs };
}

/**
 * Without the live line (a network that blocks WebSockets, a server without it) an app in front looks for changes itself: often at
 * first, then seldom, so a PC left open all day stays far inside its requests of the day.
 */
export const LOOK_MS = { often: 60_000, seldom: 5 * 60_000, oftenFor: 10 } as const;

/**
 * Whether coming to the foreground syncs, `last` the time of the last one it did (null: none yet): every time where the timing says
 * so, else once its interval has passed. A clock set back (by the student, or iOS correcting one that ran ahead) counts as due, so
 * no foreground sync waits until the clock passes the old time again.
 */
export function foregroundDue(timing: SyncTiming, now: number, last: number | null): boolean {
  if (timing.foregroundEveryMs <= 0 || last === null) return true;
  return now < last || now - last >= timing.foregroundEveryMs;
}

/** When a scheduled sync is due, asked `delay` after `now` with the first ask still waiting since `since` (null: none waits). */
export function syncDue(timing: SyncTiming, now: number, since: number | null, delay: number): number {
  const due = now + delay;
  return timing.maxWriteWaitMs === null ? due : Math.min(due, (since ?? now) + timing.maxWriteWaitMs);
}
