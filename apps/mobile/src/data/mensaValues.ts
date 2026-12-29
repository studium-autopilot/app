/** What the Mensa page keeps on this device, and how a value an older app stored is read. */
import { DEFAULT_CANTEEN, type CanteenId } from "@studium-autopilot/uni";
import type { MensaPlanState, MensaPrefs, StoredOpening } from "../state/store";

export interface MensaValues {
  /** The canteen picked last on this device; one picked on any device since it syncs comes first (`shownCanteen`). */
  canteen: CanteenId;
  /** Each canteen's plan as last fetched (`services/mensa.ts`). */
  plans: Partial<Record<CanteenId, MensaPlanState>>;
  /** Each canteen's hours and closures as last read. */
  openings: Partial<Record<CanteenId, StoredOpening>>;
  /** Never leaves the device: what someone can't eat is about their health. */
  prefs: MensaPrefs;
}

/** Raised when the reader keeps more of a meal: plans stored before are dropped rather than shown with "keine Zusatzstoffe". */
export const MEAL_PLAN_READER = 2;

export const NO_MENSA_PREFS: MensaPrefs = { price: "student", diet: "all", without: [] };

export const MENSA_DEFAULTS: MensaValues = {
  canteen: DEFAULT_CANTEEN,
  plans: {},
  openings: {},
  prefs: NO_MENSA_PREFS,
};

export function storedMensa(stored: Partial<MensaValues>): MensaValues {
  const plans = Object.entries(stored.plans ?? {}).filter(([, plan]) => plan.reader === MEAL_PLAN_READER);
  return {
    ...MENSA_DEFAULTS,
    ...stored,
    plans: Object.fromEntries(plans),
    prefs: { ...NO_MENSA_PREFS, ...stored.prefs },
  };
}
