/**
 * The background task's time: budgets, rounds and the signal that ends them. Its first refresh keeps the short budget
 * (`BACKGROUND_BUDGET_MS`), so the sync between devices, the uploads and the notifications after it fit into the shortest window
 * iOS grants. While the documents still have work left (the sync stopped at its budget), the app isn't in front and the last
 * round got somewhere, further rounds of the documents alone follow, each with its own budget and its own notifications, until
 * the task's limit: what iOS grants beyond the first seconds goes to the documents instead of waiting for the next launch. The
 * refresh log keeps one line per task.
 *
 * iOS ends the task when it likes. Its expiry aborts the round (`expired`), but expo-background-task gives the task back in the same
 * moment, so the app may be suspended first: the round then finishes at the next launch, by its clock-based budget at once.
 */
import type { SyncReport } from "@studium-autopilot/uni";
import type { RefreshRun } from "../state/connections";
import { mostUrgent } from "./problems";

/** The first refresh's budget, for everything it does. */
export const BACKGROUND_BUDGET_MS = 25_000;
/**
 * The same in iOS's app refresh, which ends after 30 seconds, some of them spent on starting the app: the uploads and the
 * notifications still have to fit, and no round follows.
 */
export const APP_REFRESH_BUDGET_MS = 15_000;
/** A later round's budget, for the documents. */
export const ROUND_BUDGET_MS = 60_000;
/**
 * No round starts once the task has run this long, and none runs past it. Android's WorkManager stops a run after 10 minutes;
 * iOS ends its task whenever it likes.
 */
export const TASK_LIMIT_MS = 8 * 60_000;
/** Shorter than this, a round would hardly finish a download. */
const MIN_ROUND_MS = 10_000;

/**
 * Ends a background refresh's documents: a signal that fires after `ms` or when `expired` does (iOS ending the task), so a download
 * that runs past either is aborted instead of cut off. `release` ends the timer and the listener.
 */
export function backgroundStop(ms: number, expired: AbortSignal | undefined): { signal: AbortSignal; release(): void } {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, ms);
  if (expired?.aborted) abort();
  expired?.addEventListener("abort", abort);
  return {
    signal: controller.signal,
    release() {
      clearTimeout(timer);
      expired?.removeEventListener("abort", abort);
    },
  };
}

/** A later round of the background task: `taskStartedAt` is when the task's first refresh started, its line in the log. */
export interface BackgroundRound {
  taskStartedAt: number;
  budgetMs: number;
}

/** The budget of a background refresh: the round's, or the first refresh's. */
export const backgroundBudget = (round: BackgroundRound | undefined): number => round?.budgetMs ?? BACKGROUND_BUDGET_MS;

/**
 * The work the documents left for later (`RefreshRun.left`): when they stopped at their budget, or its timer aborted a download,
 * never when iOS ended the task. Null otherwise.
 */
export function leftFor(report: SyncReport | null, expired: AbortSignal | undefined): number | null {
  const reason = report?.stop?.reason;
  if (!report || !(reason === "budget" || (reason === "aborted" && !expired?.aborted))) return null;
  const left = report.pending.containers + report.pending.downloads;
  return left > 0 ? left : null;
}

/**
 * The next round of the task that started at `startedAt`, or null: only while the log's newest line is this task's (a refresh the
 * student started since ends the rounds) and left documents for later, while the last round (`before`: the task's line before it)
 * downloaded something or left less, and with enough of the task's time left for a round. A file that never fits a round (one
 * of unknown size counts as 50 MB) leaves the same work each time: the rounds end instead of listing ILIAS again for nothing.
 */
export function nextRound(
  last: RefreshRun | undefined,
  startedAt: number,
  now: number,
  before?: RefreshRun,
): BackgroundRound | null {
  if (!last || last.kind !== "background" || last.startedAt < startedAt || !last.left || last.expired) return null;
  if (before && last.downloads <= before.downloads && last.left >= (before.left ?? Number.POSITIVE_INFINITY))
    return null;
  const budgetMs = Math.min(ROUND_BUDGET_MS, startedAt + TASK_LIMIT_MS - now);
  return budgetMs >= MIN_ROUND_MS ? { taskStartedAt: last.startedAt, budgetMs } : null;
}

/** A round's run folded into its task's line of the log: one line per task, from its start to the round's end. */
export function foldRound(task: RefreshRun, round: RefreshRun): RefreshRun {
  const { closed: _closed, left: _left, unreached: _unreached, ...rest } = task;
  const problem = mostUrgent([task.problem, round.problem]);
  const closed = problem === "vpn-required" ? (round.closed ?? task.closed) : undefined;
  return {
    ...rest,
    ms: round.startedAt + round.ms - task.startedAt,
    problem,
    expired: task.expired || round.expired,
    downloads: task.downloads + round.downloads,
    unknownItems: (task.unknownItems ?? 0) + (round.unknownItems ?? 0),
    failure: task.failure ?? round.failure,
    ...(closed ? { closed } : {}),
    ...(round.left ? { left: round.left } : {}),
    ...(task.unreached && round.unreached ? { unreached: true } : {}),
  };
}

/** Finished refreshes kept for Einstellungen, newest first. */
export const RUNS_KEPT = 20;

/** The log with `run` on top, `kept` lines at most; a round of the background task goes into its task's line. */
export function logRun(
  runs: readonly RefreshRun[],
  run: RefreshRun,
  round: BackgroundRound | undefined,
  kept: number,
): RefreshRun[] {
  const [task, ...older] = runs;
  if (round && task?.kind === "background" && task.startedAt === round.taskStartedAt)
    return [foldRound(task, run), ...older];
  return [run, ...runs].slice(0, kept);
}
