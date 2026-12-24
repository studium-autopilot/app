/**
 * The sync note: a refresh the student asked for (a pull, "Aktualisieren", F5) from its start to its end, in one place at the
 * bottom (over the bar, in the sidebar's foot), as Mail says "Lade 12 von 48" in its bar. The pull's spinner only answers the finger and folds (`pullPhase.ts`):
 * a spinner that vanished, a gap and then a note that began without a count read as three different things (Philip, 14.12.).
 * While it runs: "Suche nach Neuem …" with a bar that waits (a sweep) until ILIAS or Alma answered, then fills by how far the whole
 * refresh is and never goes back; once the run has read every folder it knows of, "Lade 3 von 12 …" to the end. When it
 * ends: "Aktualisiert" with the files it loaded for a moment, or what stayed old in words. A refresh that started on its own (app
 * start, the background task, a sign-in) shows none: it loads silently.
 */
import type { ClosedServices, ConnectionsSnapshot, RefreshProblem, RefreshStep } from "../state/connections";

type Refresh = ConnectionsSnapshot["refresh"];

/** The downloads of a run that lists nothing more: their total holds. */
export interface FileCount {
  done: number;
  total: number;
}

export type SyncNote =
  /**
   * Running: `share` of the whole refresh done (0–1), null while nothing answered yet. `files`: the downloads' count shown, once
   * the run read every folder it knows of; `count`: the downloads' count now, which keeps a count once shown up to date.
   */
  | { kind: "loading"; share: number | null; files: FileCount | null; count: FileCount | null }
  | { kind: "done"; downloaded: number }
  /**
   * Ended with a problem: `failed` when nothing came, else some of it stayed old. `folderLost`: on Android the student's folder
   * lost its grant, so the documents had nowhere to go, whatever else the run says (`withFolderLost`).
   */
  | {
      kind: "problem";
      failed: boolean;
      problem: RefreshProblem | null;
      closed: ClosedServices | null;
      folderLost?: true;
    };

/** How long an ending stays before the note goes: a success is read at a glance, a problem is a sentence. */
export const SYNC_NOTE_MS: Readonly<Record<"done" | "problem", number>> = { done: 2500, problem: 5000 };

/**
 * Where each step begins on the bar. The central data and the feeds are a few requests each; the documents, a page per folder and
 * a request per file, take the rest. The weights only need to keep the bar moving at a steady pace, not to be exact.
 */
const STEP_FROM: Readonly<Record<RefreshStep, number>> = {
  central: 0.03,
  timetable: 0.08,
  calendar: 0.12,
  enrollments: 0.16,
  documents: 0.2,
};

/**
 * How far the running refresh is, 0–1: where its step begins, and within the documents the pages read and files loaded of all it
 * knows of. A listing that finds more folders or files holds the share back; `noteAfter` keeps it from going back.
 */
export function refreshShare(refresh: Refresh): number {
  if (!refresh.step) return 0;
  const from = STEP_FROM[refresh.step];
  const progress = refresh.progress;
  if (refresh.step !== "documents" || !progress) return from;
  const done = progress.listed + progress.downloaded;
  const all = done + progress.toList + progress.queued;
  return all === 0 ? from : from + (1 - from) * (done / all);
}

/** The downloads' count from the documents step on: those done of all known now; null before the first. */
function downloadCount(refresh: Refresh): FileCount | null {
  const progress = refresh.progress;
  if (!refresh.running || !progress) return null;
  const total = progress.downloaded + progress.queued;
  return total > 0 ? { done: progress.downloaded, total } : null;
}

/**
 * The downloads' count once the run has read every folder it knows of, so the total won't grow from the listing; else null. (A
 * long run can still find a folder come due, `SyncProgress.toList`: the count shown then follows it, `held`.)
 */
export function refreshFiles(refresh: Refresh): FileCount | null {
  return refresh.progress?.toList === 0 || refresh.counted ? downloadCount(refresh) : null;
}

/**
 * The note for the refresh's state now; null for none. A running refresh the student asked for shows one from its start. An ending
 * shows only right after the run (`noteAfter`).
 */
export function syncNoteOf(refresh: Refresh): SyncNote | null {
  if (!refresh.watched) return null;
  if (refresh.running) {
    return {
      kind: "loading",
      share: refresh.connected ? refreshShare(refresh) : null,
      files: refreshFiles(refresh),
      count: downloadCount(refresh),
    };
  }
  if (refresh.outcome === null) return null;
  if (refresh.outcome === "done") return { kind: "done", downloaded: refresh.downloaded };
  // It never asked ILIAS or Alma: the last run's problem isn't its cause.
  if (refresh.outcome === "threw") return { kind: "problem", failed: true, problem: null, closed: null };
  return { kind: "problem", failed: refresh.outcome === "failed", problem: refresh.problem, closed: refresh.closed };
}

/**
 * A loading note after the one shown: the bar never goes back, and the count, once shown, stays to the end of the run: it follows
 * the downloads even while a folder that came due is read, keeps its last value through the steps after them (a second read of
 * the calendar), and neither number shrinks (a file skipped or failed). A waiting note (a new run) starts afresh.
 */
function held(shown: SyncNote | null, note: Extract<SyncNote, { kind: "loading" }>): SyncNote {
  if (shown?.kind !== "loading" || shown.share === null || note.share === null) return note;
  const before = shown.files;
  const now = before ? (note.count ?? note.files) : note.files;
  const files =
    now && before
      ? { done: Math.max(before.done, now.done), total: Math.max(before.total, now.total) }
      : (now ?? before);
  return { ...note, share: Math.max(shown.share, note.share), files };
}

/**
 * The note to show after a change of the refresh: a loading note held to what was shown (`held`); an ending only when this change
 * ended a run, also one that started and ended between two renders (`runs`; a storage error at its start ends it at once). A page
 * opened later, a tap download's problem after a run and the app's start with the last run's state never bring it back; else the
 * ending already shown stays till its time is up (`shown`), and nothing else.
 */
export function noteAfter(was: Refresh | null, now: Refresh, shown: SyncNote | null): SyncNote | null {
  const note = syncNoteOf(now);
  if (note?.kind === "loading") return held(shown, note);
  if (now.running) return null;
  if (was && (was.running || was.runs !== now.runs) && note) return note;
  return shown && shown.kind !== "loading" ? shown : null;
}

/**
 * Whether the sync note tells the ending of a pull's refresh, from the refresh as the pull began (`at`) and as its promise settled
 * (`end`): a run started since (also one that ended before a render, `runs`), or the pull joined one that ran and made it watched.
 * Not for a pull that waited for a run that threw (its own never started) or joined one that had ended: the note shows neither,
 * and the pull answers itself (the cross). One sign each time, never two.
 */
export function noteTells(at: Pick<Refresh, "runs" | "running">, end: Pick<Refresh, "runs" | "watched">): boolean {
  return end.runs !== at.runs || (at.running && end.watched);
}

/**
 * An ending while the student's folder is lost (Android, `folderChoice`): the folder is the problem it names, also after a run
 * that says it is done, as the documents step can't tell a folder gone from one with nothing new. A loading note stays.
 */
export function withFolderLost(note: SyncNote | null, folderLost: boolean): SyncNote | null {
  if (!folderLost || !note || note.kind === "loading") return note;
  return {
    kind: "problem",
    failed: note.kind === "problem" && note.failed,
    problem: null,
    closed: null,
    folderLost: true,
  };
}
