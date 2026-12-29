/**
 * The Studierendenwerk's meal plans for the `mensa` tool, read with the app's own reader through a `mensa` session (host
 * allowlist, throttle). Each canteen's plan is kept for half an hour in memory; when the feed fails, the last plan read is
 * served with its time, and only without one is the feed "unavailable". After a failed fetch none for `MENSA_RETRY_MS`, so an
 * outage or a changed feed never turns every tool call into a request to the site.
 *
 * The plan doesn't know when a canteen is closed, so every answer carries what the overview of opening hours says of it. One page
 * names all canteens of a kind and is kept for `HOURS_MAX_AGE_MS`; one that couldn't be read is asked for again with the next plan,
 * and until then `opening` is undefined, which the tool says.
 *
 * One fetch at a time, whatever the canteen: a call for the canteen being fetched shares that fetch, a call for another gets its
 * last plan or `busy` at once, never a place in a queue. In workerd a request waiting on a promise it made itself, which only
 * another request resolves, is cancelled as hung, and a slot handed to it then is lost for good (docs/connector.md
 * data); the shared fetch's promise belongs to the request that fetches, which workerd lets the others await. A fetch still
 * unsettled `runningMs` after it started was cut off with its request, so it counts as running no longer.
 */
import type { Clock } from "@studium-autopilot/core";
import {
  canteenOf,
  fetchMealPlan,
  fetchOpenings,
  LIMITS,
  type Canteen,
  type CanteenId,
  type CanteenOpening,
  type MealDay,
  type Session,
} from "@studium-autopilot/uni";

export const MENSA_MAX_AGE_MS = 30 * 60_000;
export const MENSA_RETRY_MS = 5 * 60_000;
/** Closures are announced weeks ahead, and the page costs more to read than a plan. */
export const HOURS_MAX_AGE_MS = 6 * 60 * 60_000;
/** Past a page's own time limit and a wait for its start. A session whose transport ends sooner passes its own `runningMs`. */
const DEFAULT_RUNNING_MS = 2 * LIMITS.pageTimeoutMs;

export type MensaPlan = (
  | { kind: "ok"; fetchedAt: number; days: readonly MealDay[] }
  | { kind: "unavailable" }
  | { kind: "busy" }
) & {
  /** What the overview says of the canteen; undefined where it couldn't be read or doesn't name it. */
  opening?: CanteenOpening | undefined;
};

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
  const hours = new Map<string, { readAt: number; canteens: Readonly<Partial<Record<CanteenId, CanteenOpening>>> }>();
  const failedAt = new Map<CanteenId, number>();
  const running = new Map<CanteenId, { startedAt: number; plan: Promise<MensaPlan> }>();

  function lastOf(canteen: Canteen, without: "unavailable" | "busy" = "unavailable"): MensaPlan {
    const opening = hours.get(canteen.hoursSource.url)?.canteens[canteen.id];
    const last = kept.get(canteen.id);
    return last ? { kind: "ok", ...last, opening } : { kind: without, opening };
  }

  async function readHours(canteen: Canteen, now: number): Promise<void> {
    const url = canteen.hoursSource.url;
    const last = hours.get(url);
    if (last && now - last.readAt < HOURS_MAX_AGE_MS) return;
    const read = await fetchOpenings(deps.session, canteen);
    if (read.kind === "openings") hours.set(url, { readAt: now, canteens: read.canteens });
  }

  async function fetchPlan(canteen: Canteen): Promise<MensaPlan> {
    const now = deps.clock.now();
    const [read] = await Promise.all([fetchMealPlan(deps.session, canteen, deps.clock), readHours(canteen, now)]);
    if (read.kind === "plan") {
      kept.set(canteen.id, { fetchedAt: now, days: read.days });
      failedAt.delete(canteen.id);
    } else failedAt.set(canteen.id, now);
    return lastOf(canteen);
  }

  return {
    plan(id) {
      const canteen = canteenOf(id);
      if (!canteen) return Promise.resolve({ kind: "unavailable" });
      const now = deps.clock.now();
      const last = kept.get(id);
      if (last && now - last.fetchedAt < maxAge) return Promise.resolve(lastOf(canteen));
      const failed = failedAt.get(id);
      if (failed !== undefined && now - failed < retry) return Promise.resolve(lastOf(canteen));
      const live = [...running].filter(([, fetch]) => now - fetch.startedAt < runningFor);
      const shared = live.find(([other]) => other === id);
      if (shared) return shared[1].plan;
      if (live.length > 0) return Promise.resolve(lastOf(canteen, "busy"));
      const entry = {
        startedAt: now,
        plan: fetchPlan(canteen).finally(() => {
          if (running.get(id) === entry) running.delete(id);
        }),
      };
      running.set(id, entry);
      return entry.plan;
    },
  };
}
