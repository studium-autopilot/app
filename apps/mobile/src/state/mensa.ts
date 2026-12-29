/** The Mensa snapshot and action contracts (`store.ts`, `services/mensa.ts`). */
import type {
  Additive,
  Allergen,
  AllergenKind,
  CanteenId,
  CanteenOpening,
  MealDay,
  Meat,
} from "@studium-autopilot/uni";
import type { RefreshOutcome } from "./connections";

/** Something a student leaves out: a meat, an allergen, one grain or nut, an additive, alcohol. */
export type MealCode =
  | `meat:${Meat}`
  | `allergen:${Allergen}`
  | `kind:${AllergenKind}`
  | `additive:${Additive}`
  | "alcohol";

/** How the student reads the plan, on this device only: whose price, which diet, and what a meal must not contain. */
export interface MensaPrefs {
  price: "student" | "guest";
  diet: "all" | "vegetarian" | "vegan";
  without: readonly MealCode[];
}

/** What the Studierendenwerk's overview said of a canteen's hours and closures, and when it was read. */
export interface StoredOpening extends CanteenOpening {
  readAt: number;
}

/** A canteen's plan as last fetched on this device, and how the last fetch went (`services/mensa.ts`). */
export interface MensaPlanState {
  /** From the day of the fetch on; [] when the canteen published none. */
  days: readonly MealDay[];
  /** `MEAL_PLAN_READER` of the app that read it: a plan of another reader lacks what this one shows, and is fetched anew. */
  reader: number;
  /** Entries of the feed the reader couldn't read. */
  skipped: number;
  /** When `days` was fetched; null before the first plan arrived. */
  fetchedAt: number | null;
  /** When the last fetch was tried. */
  checkedAt: number;
  /** How it failed; the plan stays the one from `fetchedAt`. */
  problem: "offline" | "unavailable" | "unrecognised" | null;
}

/** The Mensa page: the canteen picked last, each canteen's last plan, and those being fetched now. */
export interface MensaSnapshot {
  canteen: CanteenId;
  plans: Partial<Record<CanteenId, MensaPlanState>>;
  loading: ReadonlySet<CanteenId>;
  /** Hours and closures as last read; none before the first read, and the bundled hours stand in. */
  openings: Partial<Record<CanteenId, StoredOpening>>;
  prefs: MensaPrefs;
}

export interface MensaActions {
  /** Fetches the plan of `canteen` when stale or forced; resolves when done. */
  loadMensa(canteen?: CanteenId, force?: boolean): Promise<RefreshOutcome>;
  /** The canteen the Mensa page shows, kept for the next visit; loads its plan when due. */
  chooseCanteen(canteen: CanteenId): Promise<void>;
  setPrefs(prefs: Partial<MensaPrefs>): Promise<void>;
  /** Adds one code to what the filter leaves out, or takes it back. */
  leaveOut(code: MealCode, on: boolean): Promise<void>;
}
