/**
 * The Mensa page's plans: fetched only while the page is open, never in a refresh, so the app contacts the
 * Studierendenwerk only for a student who looks. One canteen per fetch, at most every 30 minutes and anew each day unless the
 * student pulls; a failed fetch keeps the last plan and says why. With a plan comes the overview of opening hours, for its
 * closures: again after six hours, and after a failed read with the next plan, since a closure missed for six hours sends someone
 * to a closed door. Without it the page falls back to the hours the app brings.
 */
import { berlinToday, toBerlin, type IsoDate } from "@studium-autopilot/core";
import {
  canteenOf,
  DEFAULT_CANTEEN,
  fetchMealPlan,
  fetchOpenings,
  type Canteen,
  type CanteenId,
  type MealPlanResult,
  type Session,
} from "@studium-autopilot/uni";
import { MEAL_PLAN_READER } from "../data/mensaValues";
import { putUserSetting } from "../data/userRepo";
import { byStudent } from "../data/userRows";
import type { RefreshOutcome } from "../state/connections";
import type { MealCode, MensaPlanState, MensaPrefs, StoredOpening } from "../state/store";
import { writeRows } from "./rowWrite";
import { mensaSession, setDevice, type Runtime } from "./runtime";

const FRESH_MS = 30 * 60_000;
const OPENINGS_FRESH_MS = 6 * 60 * 60_000;

/** Fetch again: never fetched, tried more than 30 minutes ago, or on another day. */
export function mensaDue(state: MensaPlanState | undefined, now: number): boolean {
  if (!state) return true;
  return now - state.checkedAt >= FRESH_MS || toBerlin(state.checkedAt).date !== toBerlin(now).date;
}

/** Read the hours again: never read, more than six hours ago, or on another day. */
export function openingsDue(opening: StoredOpening | undefined, now: number): boolean {
  if (!opening) return true;
  return now - opening.readAt >= OPENINGS_FRESH_MS || toBerlin(opening.readAt).date !== toBerlin(now).date;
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
      reader: MEAL_PLAN_READER,
      skipped: result.skipped,
      fetchedAt: now,
      checkedAt: now,
      problem: null,
    };
  }
  return {
    days: (previous?.days ?? []).filter((day) => day.date >= today),
    reader: MEAL_PLAN_READER,
    skipped: previous?.skipped ?? 0,
    fetchedAt: previous?.fetchedAt ?? null,
    checkedAt: now,
    problem: result.kind,
  };
}

/** The overview names every canteen of its kind, so one read serves them all. A failed one keeps what was read before. */
async function loadOpenings(
  rt: Runtime,
  session: Session,
  canteen: Canteen,
  force: boolean,
  replaced: () => boolean,
): Promise<void> {
  const { clock } = rt.deps;
  if (!force && !openingsDue(rt.device.mensa.openings[canteen.id], clock.now())) return;
  const result = await fetchOpenings(session, canteen);
  if (result.kind !== "openings" || replaced()) return;
  const readAt = clock.now();
  const read = Object.fromEntries(Object.entries(result.canteens).map(([id, opening]) => [id, { ...opening, readAt }]));
  const { mensa } = rt.device;
  await setDevice(rt, "mensa", { ...mensa, openings: { ...mensa.openings, ...read } });
}

/** The demo and the real canteens never mix: a fetch still running when one replaces the other stores nothing (`replaced`). */
export function forgetMensaLoads(rt: Runtime): void {
  rt.mensa.loading = new Set();
  rt.mensa.loads = new Map();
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
  const settled = () => {
    rt.mensa.loading = new Set([...rt.mensa.loading].filter((loading) => loading !== canteen.id));
  };
  const session = mensaSession(rt);
  const replaced = () => rt.mensa.loads.get(canteen.id) !== load;
  const load: Promise<RefreshOutcome> = (async (): Promise<RefreshOutcome> => {
    try {
      // One after the other, the plan first: the throttle would hold the second back anyway.
      const result = await fetchMealPlan(session, canteen, clock);
      if (replaced()) return "done";
      const { mensa } = rt.device;
      const next = nextPlanState(mensa.plans[canteen.id], result, clock.now(), berlinToday(clock));
      await setDevice(rt, "mensa", { ...mensa, plans: { ...mensa.plans, [canteen.id]: next } });
      settled();
      // The plan shows while the hours are read. Offline, a second request would only wait for its time limit.
      rt.changed();
      if (result.kind !== "offline") await loadOpenings(rt, session, canteen, force, replaced);
      return result.kind === "plan" ? "done" : "failed";
    } finally {
      if (!replaced()) {
        settled();
        rt.mensa.loads = new Map([...rt.mensa.loads].filter(([loading]) => loading !== canteen.id));
      }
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

/** Whose prices, which diet, what to leave out; from now on, for every canteen. */
export async function setMensaPrefs(rt: Runtime, prefs: Partial<MensaPrefs>): Promise<void> {
  const { mensa } = rt.device;
  await setDevice(rt, "mensa", { ...mensa, prefs: { ...mensa.prefs, ...prefs } });
  rt.changed();
}

/** One more code to leave out, or one less, on top of what is chosen now: two quick taps both count. */
export async function leaveOut(rt: Runtime, code: MealCode, on: boolean): Promise<void> {
  const others = rt.device.mensa.prefs.without.filter((other) => other !== code);
  await setMensaPrefs(rt, { without: on ? [...others, code] : others });
}
