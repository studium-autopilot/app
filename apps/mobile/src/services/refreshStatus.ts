/**
 * What the running refresh tells the screens while it runs (`refresh` in the snapshot): its step, that it reached ILIAS or Alma,
 * and the documents' downloads. Each step is published at once, not when the run ends; the downloads' count at most every
 * `PROGRESS_MS`.
 */
import type { SyncProgress } from "@studium-autopilot/uni";
import type { FeedLog, RefreshStep } from "../state/connections";
import { feedsReadNow } from "./feedsRead";
import type { RefreshRequest } from "./refresh";
import { setDevice, type Runtime } from "./runtime";

/**
 * A refresh starts. Running from the request on, in the snapshot too: nothing that waits for the refresh (the screenshot run's ready
 * signal, after the demo sign-in or at a launch) sees an idle app before it has started.
 */
export function begun(rt: Runtime, request: Pick<RefreshRequest, "scope" | "silent">, watched: boolean): void {
  rt.uni.refresh = {
    ...rt.uni.refresh,
    running: true,
    step: null,
    progress: null,
    connected: false,
    downloaded: 0,
    runs: rt.uni.refresh.runs + 1,
    counted: false,
    watched,
    silent: !watched && request.silent === true,
    reading: request.scope !== "documents",
    outcome: null,
  };
}

/**
 * Whether the refresh that ended is still running: it threw before `runRefresh` could end it (a storage error at its start).
 * Nothing came, and the sync note, the only sign of a pulled refresh, says so; the last run's problem stays, as it is still the
 * last known state.
 */
export function threw(rt: Runtime): boolean {
  const { refresh } = rt.uni;
  if (!refresh.running) return false;
  rt.uni.refresh = {
    ...refresh,
    running: false,
    reading: false,
    step: null,
    progress: null,
    outcome: refresh.outcome ?? "threw",
  };
  return true;
}

/** The order the steps show in. They run side by side, so the furthest one begun shows and an earlier one never takes its place. */
const ORDER: readonly RefreshStep[] = ["central", "timetable", "calendar", "enrollments", "documents"];

/** The run's step; the documents' progress stays through the steps after them (a second read of the calendar), so every place keeps the count. */
export function step(rt: Runtime, current: RefreshStep): void {
  const shown = rt.uni.refresh.running ? rt.uni.refresh.step : null;
  if (shown && ORDER.indexOf(current) <= ORDER.indexOf(shown)) return;
  rt.uni.refresh = { ...rt.uni.refresh, running: true, step: current };
  rt.changed();
}

/**
 * A step read something from ILIAS or Alma: the connection works and the login holds, so a pull's spinner gives way to the sync
 * note while the documents still load (Philip, 24.11.: the spinner stayed through a whole catch-up).
 */
export function reach(rt: Runtime): void {
  if (rt.uni.refresh.connected || !rt.uni.refresh.running) return;
  rt.uni.refresh = { ...rt.uni.refresh, connected: true };
  rt.changed();
}

/**
 * A feed was read and stored: the screens show it, and its "Stand", at once instead of when the whole refresh ends. Its time is
 * stored at once too: an app opened for a moment and then ended by iOS never gets to that end, and called its data days old. The
 * feed is stored already, so a time that can't be is no failure of it; the refresh's end stores it again.
 */
export async function feedRead(rt: Runtime, log: FeedLog): Promise<void> {
  const feedsReadAt = feedsReadNow(rt.uni.refresh.feedsReadAt, log, rt.deps.clock.now());
  rt.uni.refresh = { ...rt.uni.refresh, feedsReadAt };
  rt.changed();
  await setDevice(rt, "feedsReadAt", feedsReadAt).catch((error: unknown) => rt.deps.onError?.(error, "feeds"));
}

/** The refresh about to start or running reads the feeds, or is done with them (`ConnectionsSnapshot.refresh.reading`). */
export function reading(rt: Runtime, now: boolean): void {
  if (rt.uni.refresh.reading === now) return;
  rt.uni.refresh = { ...rt.uni.refresh, reading: now };
  rt.changed();
}

/** The student asked for the running refresh too (a pull joined it): the sync note shows it from now on. */
export function watch(rt: Runtime): void {
  if (rt.uni.refresh.watched) return;
  rt.uni.refresh = { ...rt.uni.refresh, watched: true, silent: false };
  rt.changed();
}

/** How often the downloads' count reaches the screens at most: faster than anyone reads it, slower than React draws a page. */
const PROGRESS_MS = 50;
const waiting = new WeakSet<Runtime>();

/**
 * The sync's progress (the sync note makes its share and its count of it): its first page read or file loaded is the reach.
 * Published at most every `PROGRESS_MS`, the last count always: a server that answers without a pause between two files (the
 * demo's, in memory) published each one within one drawing, until React gave up ("Maximum update depth exceeded") and the
 * documents step ended without its files.
 */
export function showProgress(rt: Runtime, p: SyncProgress): void {
  if (p.listed > 0 || p.downloaded > 0) reach(rt);
  const progress = heldProgress(rt.uni.refresh.progress, p, rt.uni.refresh.counted);
  const counted = rt.uni.refresh.counted || (progress.toList === 0 && progress.downloaded + progress.queued > 0);
  rt.uni.refresh = { ...rt.uni.refresh, progress, counted };
  if (waiting.has(rt)) return;
  waiting.add(rt);
  setTimeout(() => {
    waiting.delete(rt);
    rt.changed();
  }, PROGRESS_MS);
}

/**
 * Several syncs in one documents step (the demo's second, `publishDemoVersion`) told as one: each counts on from those before, so
 * the note's counts never start again at 0. `of` turns a sync's progress into the step's; `ended` adds a finished sync's report.
 */
export function chainedCounts(): {
  of: (p: SyncProgress) => SyncProgress;
  ended: (report: { listed: number; downloaded: number }) => void;
} {
  let before = { listed: 0, downloaded: 0 };
  return {
    of: (p) => ({ ...p, listed: before.listed + p.listed, downloaded: before.downloaded + p.downloaded }),
    ended: (report) => {
      before = { listed: before.listed + report.listed, downloaded: before.downloaded + report.downloaded };
    },
  };
}

/**
 * Once the listing ended (or the count has shown, `counted`), the downloads' total holds for the run: a file that failed or didn't
 * fit leaves the queue without being loaded, and "Lade 1 von 2" must not turn into "von 1". Held here, so every place that shows
 * the count reads the same.
 */
export function heldProgress(before: SyncProgress | null, p: SyncProgress, counted = false): SyncProgress {
  if (!before || (!counted && (before.toList > 0 || p.toList > 0))) return p;
  const total = Math.max(p.downloaded + p.queued, before.downloaded + before.queued);
  return { ...p, queued: total - p.downloaded };
}
