/**
 * Where a card and a deck stand on the way to "learnt" (Philip, 05.12.: learn a deck over days to weeks until it is fully learnt,
 * then check now and then which cards were forgotten). A card is learnt once it is a review card whose FSRS stability reaches
 * `LEARNT_STABILITY`: three weeks after its last rating it is still recalled with 90 %. Until then its reviews come at least every
 * `LEARNING_GAP_DAYS`, whatever the FSRS interval; once learnt it leaves the daily queue and comes back only through a check
 * (`check.ts`). A deck is learnt when all its active cards are.
 *
 * Both rules sit on top of the scheduler's state, which stays as FSRS computes it: the log replays to the same states on every
 * app version, and a review that comes earlier than its interval is one FSRS models (a shorter elapsed time).
 */
import type { CardState } from "./cardState";

/** Stability in days from which a card counts as learnt. */
export const LEARNT_STABILITY = 21;
/** The longest gap between two reviews of a card that isn't learnt yet. */
export const LEARNING_GAP_DAYS = 7;

export function isLearnt(state: CardState | undefined): boolean {
  return !!state && state.phase === "review" && state.stability >= LEARNT_STABILITY;
}

/**
 * The learning day a review card that isn't learnt yet comes back: its FSRS due day, at most `LEARNING_GAP_DAYS` after its last
 * rating (the scheduler sets `dueDay` = day of the rating + `intervalDays`). Null for learnt cards and cards not in review.
 */
export function reviewDay(state: CardState): number | null {
  if (state.phase !== "review" || isLearnt(state)) return null;
  return state.dueDay - state.intervalDays + Math.min(state.intervalDays, LEARNING_GAP_DAYS);
}

/** Days from a rating to the card's next review: null when the rating made it learnt (it comes back only in a check). */
export function reviewGapDays(state: CardState): number | null {
  if (state.phase !== "review" || isLearnt(state)) return null;
  return Math.min(state.intervalDays, LEARNING_GAP_DAYS);
}

/** `empty`: no active card; `new`: none rated yet; `learning`: some not learnt; `learnt`: every active card is. */
export type DeckStage = "empty" | "new" | "learning" | "learnt";

/** The stage of a deck from its cards' states; suspended cards don't count. */
export function deckStage(states: readonly (CardState | undefined)[]): DeckStage {
  const active = states.filter((s) => !s?.suspended);
  if (!active.length) return "empty";
  if (active.every((s) => isLearnt(s))) return "learnt";
  return active.some((s) => s && s.phase !== "new") ? "learning" : "new";
}
