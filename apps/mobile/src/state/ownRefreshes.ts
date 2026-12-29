/**
 * The refreshes the store starts on its own, never asked by the student: at a launch, on a return and, checked every minute
 * (`refreshWhileOpenEveryMs`), while the app is open, when one is due (`ownRefreshDueAt`), and the background task's: its first refresh, then rounds of the documents that are left
 * (`services/backgroundRounds.ts`).
 */
import { nextRound } from "../services/backgroundRounds";
import type { RefreshRequest } from "../services/refresh";
import type { AppStoreDeps, Runtime } from "../services/runtime";
import type { RefreshOutcome, RefreshRun } from "./connections";

const AUTO_REFRESH_INTERVAL_MS = 15 * 60_000;
/** After a refresh that reached nothing (a tunnel, the campus Wi-Fi's sign-in page, eduVPN off): 1, 2, 4, 8, then 15 minutes. */
const UNREACHED_FIRST_MS = 60_000;
/** The student comes back, maybe from switching on Wi-Fi or eduVPN; still not at every flick between two apps. */
const UNREACHED_ON_RETURN_MS = 20_000;

/** The run read nothing because there was no way to the university: it spares its servers nothing to wait the 15 minutes. */
const unreached = (run: RefreshRun): boolean =>
  (run.problem === "offline" || run.problem === "vpn-required") && !run.feeds && run.downloads === 0;

/** When the store may refresh on its own again after a refresh begun at `last`; `runs` newest first. */
export function ownRefreshDueAt(last: number, runs: readonly RefreshRun[], returning: boolean): number {
  // A run that threw logs nothing: the newest logged one is then an older one, and the 15 minutes hold.
  if (runs[0]?.startedAt !== last) return last + AUTO_REFRESH_INTERVAL_MS;
  const reachedAt = runs.findIndex((run) => !unreached(run));
  const failures = reachedAt < 0 ? runs.length : reachedAt;
  if (failures === 0) return last + AUTO_REFRESH_INTERVAL_MS;
  if (returning) return last + UNREACHED_ON_RETURN_MS;
  return last + Math.min(AUTO_REFRESH_INTERVAL_MS, UNREACHED_FIRST_MS * 2 ** (failures - 1));
}

export interface OwnRefreshes {
  /**
   * A refresh when one is due (or the last was killed on the way); nothing before the first start is done. `returning`: the app
   * was launched or came to the front, not the check while it is open.
   */
  auto(returning: boolean): Promise<void>;
  /** Before a launch or a return draws its first page: says that the refresh `auto` starts next is coming (`refresh.reading`). */
  expect(r: Runtime): void;
  /** After the launch: starts the check while the app is open. */
  watch(): void;
  /** The expo-background-task run; `expired` fires when iOS ends the task early. */
  background(expired?: AbortSignal): Promise<void>;
  /** The store closes: the check stops and no further round starts. */
  stop(): void;
}

export function ownRefreshes(
  deps: AppStoreDeps & { autoRefresh?: boolean },
  runtime: () => Promise<Runtime>,
  start: (r: Runtime, request: RefreshRequest) => Promise<RefreshOutcome>,
  syncInBackground: (r: Runtime, startedAt: number) => Promise<void>,
  /** Another refresh waits for the running round. */
  othersWaiting: () => boolean,
): OwnRefreshes {
  let dueCheck: ReturnType<typeof setInterval> | undefined;
  /** The store is closing: no round starts on a database about to close. */
  let closed = false;

  function due(r: Runtime, returning: boolean): boolean {
    if (deps.autoRefresh === false || !r.user.onboarded) return false;
    const last = r.device.lastRefreshAt;
    // One refresh killed on the way (the app swiped away during the demo's first refresh) is done again at once, not after a
    // quarter of an hour of half the data; two in a row keep dying (a crash) and wait like any other.
    const killed = r.device.unfinishedRefreshes === 1;
    return last === null || killed || deps.clock.now() >= ownRefreshDueAt(last, r.device.refreshRuns, returning);
  }

  async function auto(returning: boolean): Promise<void> {
    const r = await runtime();
    if (!due(r, returning)) return;
    await start(r, { scope: "all", kind: "auto", ...(returning ? {} : { silent: true }) });
  }

  return {
    auto,
    expect(r) {
      if (deps.inForeground() && due(r, true)) r.uni.refresh = { ...r.uni.refresh, reading: true };
    },
    watch() {
      if (!deps.refreshWhileOpenEveryMs || dueCheck !== undefined) return;
      dueCheck = setInterval(() => {
        // In the background the platform's task refreshes, with its own budget.
        if (deps.inForeground()) void auto(false).catch((error: unknown) => deps.onError?.(error, "refresh"));
      }, deps.refreshWhileOpenEveryMs);
    },
    async background(expired) {
      const r = await runtime();
      const startedAt = deps.clock.now();
      const ended = expired ? { expired } : {};
      if (r.user.onboarded) await start(r, { scope: "all", kind: "background", ...ended });
      if (!expired?.aborted) await syncInBackground(r, startedAt);
      // What iOS or Android grant beyond the first refresh goes to the documents that are left; once the app is in front or
      // another refresh waits, that one takes over.
      let before: RefreshRun | undefined;
      for (;;) {
        const last = r.device.refreshRuns[0];
        const stopped = closed || expired?.aborted || deps.inForeground() || othersWaiting();
        const round = stopped ? null : nextRound(last, startedAt, deps.clock.now(), before);
        if (!round || !r.user.onboarded) break;
        before = last;
        await start(r, { scope: "documents", kind: "background", round, ...ended });
      }
    },
    stop() {
      closed = true;
      clearInterval(dueCheck);
    },
  };
}
