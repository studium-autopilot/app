/**
 * The Studierendenwerk's meal plans for the `mensa` tool, read with the app's own reader through a `mensa` session (host
 * allowlist, throttle). Each canteen's plan is kept for half an hour in memory; when the feed fails, the last plan read is
 * served with its time, and only without one is the feed "unavailable". After a failed fetch none for `MENSA_RETRY_MS`, so an
 * outage or a changed feed never turns every tool call into a request to the site.
 *
 * One fetch at a time, whatever the canteen: a call for the canteen being fetched shares that fetch, a call for another gets its
 * last plan or `busy` at once, never a place in a queue. In workerd a request waiting on a promise it made itself, which only
 * another request resolves, is cancelled as hung, and a slot handed to it then is lost for good (docs/connector.md › Public
 * data); the shared fetch's promise belongs to the request that fetches, which workerd lets the others await. A fetch still
 * unsettled `runningMs` after it started was cut off with its request, so it counts as running no longer.
 */
import type { Clock } from "@studium-autopilot/core";
import { canteenOf, fetchMealPlan, LIMITS, type CanteenId, type MealDay, type Session } from "@studium-autopilot/uni";

export const MENSA_MAX_AGE_MS = 30 * 60_000;
export const MENSA_RETRY_MS = 5 * 60_000;
/** Past a page's own time limit and a wait for its start. A session whose transport ends sooner passes its own `runningMs`. */
const DEFAULT_RUNNING_MS = 2 * LIMITS.pageTimeoutMs;

export type MensaPlan =
  | { kind: "ok"; fetchedAt: number; days: readonly MealDay[] }
  | { kind: "unavailable" }
  | { kind: "busy" };

export interface MensaSource {
  plan(canteen: CanteenId): Promise<MensaPlan>;
}

export function createMensaSource(deps: {
  session: Session;
  clock: Clock;
  maxAgeMs?: number;
  retryMs?: number;
  runningMs?: number;
}): MensaSource {
  const maxAge = deps.maxAgeMs ?? MENSA_MAX_AGE_MS;
  const retry = deps.retryMs ?? MENSA_RETRY_MS;
  const runningFor = deps.runningMs ?? DEFAULT_RUNNING_MS;
  const kept = new Map<CanteenId, { fetchedAt: number; days: readonly MealDay[] }>();
  const failedAt = new Map<CanteenId, number>();
  const running = new Map<CanteenId, { startedAt: number; plan: Promise<MensaPlan> }>();

  const lastOf = (id: CanteenId): MensaPlan => {
    const last = kept.get(id);
    return last ? { kind: "ok", ...last } : { kind: "unavailable" };
  };

  async function fetchPlan(id: CanteenId): Promise<MensaPlan> {
    const canteen = canteenOf(id);
    if (!canteen) return { kind: "unavailable" };
    const now = deps.clock.now();
    const read = await fetchMealPlan(deps.session, canteen, deps.clock);
    if (read.kind === "plan") {
      kept.set(id, { fetchedAt: now, days: read.days });
      failedAt.delete(id);
      return { kind: "ok", fetchedAt: now, days: read.days };
    }
    failedAt.set(id, now);
    return lastOf(id);
  }

  return {
    plan(id) {
      const now = deps.clock.now();
      const last = kept.get(id);
      if (last && now - last.fetchedAt < maxAge) return Promise.resolve({ kind: "ok", ...last });
      const failed = failedAt.get(id);
      if (failed !== undefined && now - failed < retry) return Promise.resolve(lastOf(id));
      const live = [...running].filter(([, fetch]) => now - fetch.startedAt < runningFor);
      const shared = live.find(([canteen]) => canteen === id);
      if (shared) return shared[1].plan;
      if (live.length > 0) return Promise.resolve(kept.has(id) ? lastOf(id) : { kind: "busy" });
      const entry = {
        startedAt: now,
        plan: fetchPlan(id).finally(() => {
          if (running.get(id) === entry) running.delete(id);
        }),
      };
      running.set(id, entry);
      return entry.plan;
    },
  };
}
