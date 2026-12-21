/**
 * How likely a student still remembers a review card now: FSRS's forgetting curve over the whole learning days since its last
 * rating, the same value the scheduler feeds into the next memory state (`nextMemoryState`). New cards and cards in learning or
 * relearning steps have no such value: their memory is short-term, which FSRS doesn't model as a chance.
 */
import type { CardState } from "./cardState";
import { FSRS6_DEFAULT_WEIGHTS, forgettingCurve } from "./fsrs";
import { elapsedDays } from "./scheduler";

/** Recall probability (0–1) of a review card at `now`, or null for new cards and cards in learning steps. */
export function recallChance(
  card: CardState,
  now: number,
  dayStartHour: number,
  weights: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number | null {
  if (card.phase !== "review" || !(card.stability > 0)) return null;
  return forgettingCurve(weights, elapsedDays(card, now, dayStartHour), card.stability);
}
