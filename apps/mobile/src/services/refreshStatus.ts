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

/** The sync's progress: its first page read is the reach; while it lists folders not read yet nothing loads, and the step's text stays. */
export function showProgress(rt: Runtime, p: SyncProgress): void {
  if (p.listed > 0) reach(rt);
  rt.refresh = { ...rt.refresh, progress: p.downloaded > 0 ? { done: p.downloaded, total: p.downloaded + p.queued } : null };
  rt.changed();
}
