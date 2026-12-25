/**
 * Only on the branch trial/heute: the stores behind "Beispieltage (Test)". Each day is a store of its own like the first start's
 * test row (`firstStartTrial.ts`: every way out ends in memory), whose clock stands still at the day's minute and whose student
 * is the demo's. Nothing here imports the app's own store or a module that stores or sends (`lookDays.test.ts` holds that).
 */
import { berlinToUtc, type Clock, type IsoDate } from "@studium-autopilot/core";
import { DEMO_USERNAME } from "@studium-autopilot/demo";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { firstStartTrialDeps } from "./firstStartTrial";

export interface LookDay {
  title: string;
  date: IsoDate;
  minute: number;
  /** A student who just set the app up, without a Uni-Login; else the demo's in the middle of their studies. */
  fresh?: true;
}

export const LOOK_DAYS: readonly LookDay[] = [
  { title: "Eine Veranstaltung läuft", date: "2026-11-16", minute: 14 * 60 + 30 },
  { title: "Voller Vormittag", date: "2026-11-18", minute: 9 * 60 },
  { title: "Abend", date: "2026-11-16", minute: 20 * 60 + 15 },
  { title: "Samstag", date: "2026-11-21", minute: 11 * 60 },
  { title: "Weihnachtspause", date: "2026-12-24", minute: 10 * 60 },
  { title: "Klausurtag", date: "2027-02-08", minute: 7 * 60 + 30 },
  { title: "Anmeldung endet bald", date: "2027-01-14", minute: 9 * 60 },
  { title: "Neu, ohne Uni-Login", date: "2026-11-16", minute: 14 * 60 + 30, fresh: true },
];

/** The day's store, and when its student is in it. */
export function openLookDay(day: LookDay): { store: AppStoreHandle; ready: Promise<void> } {
  const at = berlinToUtc(day.date, day.minute);
  const clock: Clock = { now: () => at };
  // Nothing waits for a clock that stands still.
  const store = createAppStore({ ...firstStartTrialDeps(clock), sleep: async () => undefined });
  const fill = async () => {
    await store.ready;
    const { account, study } = store.actions;
    if (day.fresh) {
      await account.refresh("central");
      await study.answerFirstStart({ programme: "po2021" });
      await study.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
      return;
    }
    await account.saveUniLogin(DEMO_USERNAME, "demo");
    await account.refresh("all");
  };
  return { store, ready: fill() };
}
