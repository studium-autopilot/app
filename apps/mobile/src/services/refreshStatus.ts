/**
 * What the running refresh tells the screens while it runs (`refresh` in the snapshot): its step, that it reached ILIAS or Alma,
 * and the documents' downloads. Each change is published at once, not when the run ends.
 */
import type { SyncProgress } from "@studium-autopilot/uni";
import type { RefreshStep } from "../state/connections";
import type { Runtime } from "./runtime";

/** The run's step; the documents' progress stays through the steps after them (a second read of the calendar), so every place keeps the count. */
export function step(rt: Runtime, current: RefreshStep): void {
  rt.refresh = { ...rt.refresh, running: true, step: current };
  rt.changed();
}

/**
 * A step read something from ILIAS or Alma: the connection works and the login holds, so a pull's spinner gives way to the sync
 * note while the documents still load (Philip, 24.11.: the spinner stayed through a whole catch-up).
 */
export function reach(rt: Runtime): void {
  if (rt.refresh.connected || !rt.refresh.running) return;
  rt.refresh = { ...rt.refresh, connected: true };
  rt.changed();
}

/** The student asked for the running refresh too (a pull joined it): the sync note shows it from now on. */
export function watch(rt: Runtime): void {
  if (rt.refresh.watched) return;
  rt.refresh = { ...rt.refresh, watched: true };
  rt.changed();
}

/** The sync's progress (the sync note makes its share and its count of it): its first page read or file loaded is the reach. */
export function showProgress(rt: Runtime, p: SyncProgress): void {
  if (p.listed > 0 || p.downloaded > 0) reach(rt);
  const progress = heldProgress(rt.refresh.progress, p, rt.refresh.counted);
  const counted = rt.refresh.counted || (progress.toList === 0 && progress.downloaded + progress.queued > 0);
  rt.refresh = { ...rt.refresh, progress, counted };
  rt.changed();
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
