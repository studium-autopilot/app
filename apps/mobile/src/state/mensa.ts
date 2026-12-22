/** The Mensa snapshot and action contracts (`store.ts`, `services/mensa.ts`). */
import type { CanteenId, MealDay } from "@studium-autopilot/uni";
import type { RefreshOutcome } from "./connections";

/** A canteen's plan as last fetched on this device, and how the last fetch went (`services/mensa.ts`). */
export interface MensaPlanState {
  /** From the day of the fetch on; [] when the canteen published none. */
  days: readonly MealDay[];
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
}

export interface MensaActions {
  /** Fetches the plan of `canteen` when stale or forced; resolves when done. */
  loadMensa(canteen?: CanteenId, force?: boolean): Promise<RefreshOutcome>;
  /** The canteen the Mensa page shows, kept for the next visit; loads its plan when due. */
  chooseCanteen(canteen: CanteenId): Promise<void>;
}
