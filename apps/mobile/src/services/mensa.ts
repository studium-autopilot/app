/**
 * The Mensa page's plans: fetched only while the page is open, never in a refresh, so the app contacts the
 * Studierendenwerk only for a student who looks. One canteen per fetch, at most every 30 minutes and anew each day unless the
 * student pulls; a failed fetch keeps the last plan and says why.
 */
import { berlinToday, toBerlin, type IsoDate } from "@studium-autopilot/core";
import { canteenOf, DEFAULT_CANTEEN, fetchMealPlan, type CanteenId, type MealPlanResult } from "@studium-autopilot/uni";
import { putUserSetting } from "../data/userRepo";
import { byStudent } from "../data/userRows";
import type { RefreshOutcome } from "../state/connections";
import type { MensaPlanState } from "../state/store";
import { writeRows } from "./rowWrite";
import { mensaSession, setDevice, type Runtime } from "./runtime";

const FRESH_MS = 30 * 60_000;

/** Fetch again: never fetched, tried more than 30 minutes ago, or on another day. */
export function mensaDue(state: MensaPlanState | undefined, now: number): boolean {
  if (!state) return true;
  return now - state.checkedAt >= FRESH_MS || toBerlin(state.checkedAt).date !== toBerlin(now).date;
}

/** The state after a fetch: a plan replaces the old one (its days from `today` on); a failure keeps the old plan and names it. */
export function nextPlanState(
  previous: MensaPlanState | undefined,
  result: MealPlanResult,
  now: number,
  today: IsoDate,
): MensaPlanState {
  if (result.kind === "plan") {
    return {
      days: result.days.filter((day) => day.date >= today),
      skipped: result.skipped,
      fetchedAt: now,
      checkedAt: now,
      problem: null,
    };
  }
  return {
    days: (previous?.days ?? []).filter((day) => day.date >= today),
    skipped: previous?.skipped ?? 0,
    fetchedAt: previous?.fetchedAt ?? null,
    checkedAt: now,
    problem: result.kind,
  };
}

/**
 * The plan of `id`, unless a fresh one is there (`force`: the student pulled). Runs once per canteen at a time: a pull while it
 * runs gets that fetch's outcome, "failed" when the plan didn't come.
 */
export function loadMensa(rt: Runtime, id: CanteenId, force: boolean): Promise<RefreshOutcome> {
  const canteen = canteenOf(id) ?? canteenOf(DEFAULT_CANTEEN);
  if (!canteen) return Promise.resolve("done");
  const running = rt.mensa.loads.get(canteen.id);
  if (running) return running;
  const { clock } = rt.deps;
  if (!force && !mensaDue(rt.device.mensa.plans[canteen.id], clock.now())) return Promise.resolve("done");
  rt.mensa.loading = new Set([...rt.mensa.loading, canteen.id]);
  rt.changed();
  const load = (async (): Promise<RefreshOutcome> => {
    try {
      const result = await fetchMealPlan(mensaSession(rt), canteen, clock);
      const { mensa } = rt.device;
      const next = nextPlanState(mensa.plans[canteen.id], result, clock.now(), berlinToday(clock));
      await setDevice(rt, "mensa", { ...mensa, plans: { ...mensa.plans, [canteen.id]: next } });
      return result.kind === "plan" ? "done" : "failed";
    } finally {
      rt.mensa.loading = new Set([...rt.mensa.loading].filter((loading) => loading !== canteen.id));
      rt.mensa.loads = new Map([...rt.mensa.loads].filter(([loading]) => loading !== canteen.id));
    }
  })();
  rt.mensa.loads = new Map([...rt.mensa.loads, [canteen.id, load]]);
  return load;
}

/** The canteen the page shows: the one picked last on any of the student's devices, or on this one before that was synced. */
export const shownCanteen = (rt: Runtime): CanteenId => canteenOf(rt.user.canteen ?? "")?.id ?? rt.device.mensa.canteen;

/** The canteen the page shows from now on, also after a restart and on the student's other devices; its plan loads when due. */
export async function chooseCanteen(rt: Runtime, id: CanteenId): Promise<void> {
  if (!canteenOf(id)) return;
  await writeRows(rt, (tx, at) => putUserSetting(tx, "canteen", id, at, byStudent(at)));
  rt.user = { ...rt.user, canteen: id };
  await setDevice(rt, "mensa", { ...rt.device.mensa, canteen: id });
  rt.changed();
  await loadMensa(rt, id, false);
}
