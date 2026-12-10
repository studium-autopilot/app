/**
 * The sync note: what a refresh the student asked for (a pull, "Aktualisieren") is doing once a pull's spinner has folded, at the
 * bottom beside ≡, as Mail says "Lade 12 von 48" in its bar (Philip, 24.11.: after a long spinner the page sprang back while the
 * documents went on loading unseen, so he couldn't tell whether the refresh had worked, failed or still ran). While it loads: the
 * step, or the downloads done of those queued, with a bar. When it ends: "Aktualisiert" for a moment, or what stayed old in
 * words. A refresh that started on its own (app start, the background task, a sign-in) shows none: it loads silently as before.
 */
import type { ClosedServices, ConnectionsSnapshot, RefreshProblem, RefreshStep } from "../state/connections";

type Refresh = ConnectionsSnapshot["refresh"];

export type SyncNote =
  /** Reached ILIAS or Alma and still loading: `progress` while documents download, else the step (an open bar). */
  | { kind: "loading"; step: RefreshStep | null; progress: { done: number; total: number } | null }
  | { kind: "done" }
  /**
   * Ended with a problem: `failed` when nothing came (the pull's cross), else some of it stayed old. `folderLost`: on Android the
   * student's folder lost its grant, so the documents had nowhere to go, whatever else the run says (`withFolderLost`).
   */
  | { kind: "problem"; failed: boolean; problem: RefreshProblem | null; closed: ClosedServices | null; folderLost?: true };

/** How long an ending stays before the note goes: a success is read at a glance, a problem is a sentence. */
export const SYNC_NOTE_MS: Readonly<Record<"done" | "problem", number>> = { done: 2500, problem: 5000 };

/**
 * The note for the refresh's state now; null for none. A running refresh shows one only once it reached ILIAS or Alma: until
 * then the pull's spinner or the button's own is the sign. An ending shows only right after the run (`noteAfter`).
 */
export function syncNoteOf(refresh: Refresh): SyncNote | null {
  if (!refresh.watched) return null;
  if (refresh.running) return refresh.connected ? { kind: "loading", step: refresh.step, progress: refresh.progress } : null;
  if (refresh.outcome === null) return null;
  if (refresh.outcome === "done") return { kind: "done" };
  return { kind: "problem", failed: refresh.outcome === "failed", problem: refresh.problem, closed: refresh.closed };
}

/**
 * The note to show after a change of the refresh: a loading note as it is; an ending only when this change ended the run (a
 * page opened later, a tap download's problem after it, the app's start with the last run's state never bring it back); else
 * the ending already shown stays till its time is up (`shown`), and nothing else.
 */
export function noteAfter(was: Refresh | null, now: Refresh, shown: SyncNote | null): SyncNote | null {
  const note = syncNoteOf(now);
  if (note?.kind === "loading") return note;
  if (now.running) return null;
  if (was?.running && note) return note;
  return shown && shown.kind !== "loading" ? shown : null;
}

/**
 * An ending while the student's folder is lost (Android, `folderChoice`): the folder is the problem it names, also after a run
 * that says it is done, as the documents step can't tell a folder gone from one with nothing new. A loading note stays.
 */
export function withFolderLost(note: SyncNote | null, folderLost: boolean): SyncNote | null {
  if (!folderLost || !note || note.kind === "loading") return note;
  return { kind: "problem", failed: note.kind === "problem" && note.failed, problem: null, closed: null, folderLost: true };
}

/** How full the bar is: the share of downloads done, or null for an open bar (no count yet). */
export function noteShare(note: SyncNote): number | null {
  if (note.kind !== "loading" || !note.progress || note.progress.total === 0) return null;
  return Math.min(1, note.progress.done / note.progress.total);
}
