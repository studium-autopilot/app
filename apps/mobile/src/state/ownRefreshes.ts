/**
 * The refreshes the store starts on its own, never asked by the student: at a launch and in the foreground when the last one is
 * 15 minutes old (once more after one killed on the way), in the Windows app the same check every minute while it runs
 * (`refreshWhileOpenEveryMs`), and the background task's: its first refresh, then rounds of the documents that are left
 * (`services/backgroundRounds.ts`).
 */
import { nextRound } from "../services/backgroundRounds";
import type { RefreshRequest } from "../services/refresh";
import type { AppStoreDeps, Runtime } from "../services/runtime";
import type { RefreshOutcome, RefreshRun } from "./connections";

const AUTO_REFRESH_INTERVAL_MS = 15 * 60_000;

export interface OwnRefreshes {
  /** A refresh when the last one is 15 minutes old (or was killed on the way); nothing before the first start is done. */
  auto(): Promise<void>;
  /** After the launch: starts the Windows app's check while it runs. */
  watch(): void;
  /** The expo-background-task run; `expired` fires when iOS ends the task early. */
  background(expired?: AbortSignal): Promise<void>;
  /** The store closes: the Windows app's check stops and no further round starts. */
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

  async function auto(): Promise<void> {
    const r = await runtime();
    if (deps.autoRefresh === false || !r.user.onboarded) return;
    const last = r.device.lastRefreshAt;
    // One refresh killed on the way (the app swiped away during the demo's first refresh) is done again at once, not after a
    // quarter of an hour of half the data; two in a row keep dying (a crash) and wait like any other.
    const killed = r.device.unfinishedRefreshes === 1;
    if (last !== null && deps.clock.now() - last < AUTO_REFRESH_INTERVAL_MS && !killed) return;
    await start(r, { scope: "all", kind: "auto" });
  }

  return {
    auto,
    watch() {
      if (!deps.refreshWhileOpenEveryMs || dueCheck !== undefined) return;
      dueCheck = setInterval(
        () => void auto().catch((error: unknown) => deps.onError?.(error, "refresh")),
        deps.refreshWhileOpenEveryMs,
      );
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
