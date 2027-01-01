/**
 * The refreshes the store starts on its own, never asked by the student: at a launch, on a return and, checked every minute
 * (`refreshWhileOpenEveryMs`), while the app is open, when one is due (`ownRefreshDueAt`), and the background task's: its first refresh, then rounds of the documents that are left
 * (`services/backgroundRounds.ts`).
 */
import { APP_REFRESH_BUDGET_MS, nextRound } from "../services/backgroundRounds";
import type { RefreshRequest } from "../services/refresh";
import type { AppStoreDeps, Runtime } from "../services/runtime";
import type { RefreshOutcome, RefreshRun } from "./connections";

const AUTO_REFRESH_INTERVAL_MS = 15 * 60_000;
/** After a refresh that reached nothing for lack of a connection (a tunnel, a lift): 1, 2, 4, 8, then 15 minutes. */
const UNREACHED_FIRST_MS = 60_000;
/**
 * The student comes back, maybe from switching on Wi-Fi or eduVPN: 20 s after such a refresh ended, not at every flick between two
 * apps, and up to 2 minutes when it keeps failing.
 */
const UNREACHED_ON_RETURN_MS = 20_000;
const UNREACHED_ON_RETURN_MAX_MS = 2 * 60_000;

/** The run read nothing because there was no way to the university. */
const unreached = (run: RefreshRun): boolean =>
  run.unreached === true && (run.problem === "offline" || run.problem === "vpn-required");

/** When the store may refresh on its own again after a refresh begun at `last`; `runs` newest first. */
export function ownRefreshDueAt(last: number, runs: readonly RefreshRun[], returning: boolean): number {
  // A run that threw logs nothing: the newest logged one is then an older one, and the 15 minutes hold.
  if (runs[0]?.startedAt !== last) return last + AUTO_REFRESH_INTERVAL_MS;
  const reachedAt = runs.findIndex((run) => !unreached(run));
  const failures = reachedAt < 0 ? runs.length : reachedAt;
  if (failures === 0) return last + AUTO_REFRESH_INTERVAL_MS;
  const wait = (first: number, max: number) => Math.min(max, first * 2 ** (failures - 1));
  if (returning) return last + runs[0].ms + wait(UNREACHED_ON_RETURN_MS, UNREACHED_ON_RETURN_MAX_MS);
  // While the app just stays open: ILIAS and Alma not answering looks the same as eduVPN off, and then every open app would ask
  // again within minutes. Without a connection nothing reaches them.
  if (runs[0].problem === "vpn-required") return last + AUTO_REFRESH_INTERVAL_MS;
  return last + wait(UNREACHED_FIRST_MS, AUTO_REFRESH_INTERVAL_MS);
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
  /** The expo-background-task run; `expired` fires when iOS ends the task early; `short`: in iOS's app refresh. */
  background(expired?: AbortSignal, short?: boolean): Promise<void>;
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
  /** The last refresh was stopped when the student left the app: it goes on at once when they are back. */
  cutOff: () => boolean = () => false,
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
    const cut = returning && cutOff();
    return last === null || killed || cut || deps.clock.now() >= ownRefreshDueAt(last, r.device.refreshRuns, returning);
  }

  async function auto(returning: boolean): Promise<void> {
    const r = await runtime();
    if (!due(r, returning)) return;
    await start(r, { scope: "all", kind: "auto", ...(returning ? {} : { silent: true }) });
    // It joined the stopped one, which was still putting things down.
    if (returning && cutOff()) await start(r, { scope: "all", kind: "auto" });
  }

  return {
    auto,
    expect(r) {
      // One that runs already says itself what it still reads; it looks unfinished, as a killed one does.
      if (deps.inForeground() && !r.uni.refresh.running && due(r, true))
        r.uni.refresh = { ...r.uni.refresh, reading: true, silent: false };
    },
    watch() {
      if (!deps.refreshWhileOpenEveryMs || dueCheck !== undefined) return;
      dueCheck = setInterval(() => {
        // In the background the platform's task refreshes, with its own budget.
        if (deps.inForeground()) void auto(false).catch((error: unknown) => deps.onError?.(error, "refresh"));
      }, deps.refreshWhileOpenEveryMs);
    },
    async background(expired, short = false) {
      const r = await runtime();
      const startedAt = deps.clock.now();
      const ended = expired ? { expired } : {};
      if (r.user.onboarded)
        await start(r, {
          scope: "all",
          kind: "background",
          ...ended,
          ...(short ? { budgetMs: APP_REFRESH_BUDGET_MS } : {}),
        });
      if (!expired?.aborted) await syncInBackground(r, startedAt);
      // What iOS or Android grant beyond the first refresh goes to the documents that are left; once the app is in front or
      // another refresh waits, that one takes over.
      let before: RefreshRun | undefined;
      for (;;) {
        const last = r.device.refreshRuns[0];
        const stopped = short || closed || expired?.aborted || deps.inForeground() || othersWaiting();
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
