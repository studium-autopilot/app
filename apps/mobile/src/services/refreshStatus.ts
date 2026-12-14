/**
 * What the running refresh tells the screens while it runs (`refresh` in the snapshot): its step, that it reached ILIAS or Alma,
 * and the documents' downloads. Each change is published at once, not when the run ends.
 */
import type { SyncProgress } from "@studium-autopilot/uni";
import type { RefreshStep } from "../state/connections";
import type { Runtime } from "./runtime";

export function step(rt: Runtime, current: RefreshStep): void {
  rt.refresh = { ...rt.refresh, running: true, step: current, progress: null };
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
  rt.refresh = { ...rt.refresh, progress: heldProgress(rt.refresh.progress, p) };
  rt.changed();
}

/**
 * Once the listing ended, the downloads' total holds for the run: a file that failed or didn't fit leaves the queue without being
 * loaded, and "Lade 1 von 2" must not turn into "von 1". Held here, so every place that shows the count reads the same.
 */
export function heldProgress(before: SyncProgress | null, p: SyncProgress): SyncProgress {
  if (!before || before.toList > 0 || p.toList > 0) return p;
  const total = Math.max(p.downloaded + p.queued, before.downloaded + before.queued);
  return { ...p, queued: total - p.downloaded };
}
