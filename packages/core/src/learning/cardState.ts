/**
 * The scheduling state of one card, flat so it maps onto one `card_state` row. It is a cache: the event log is the source of
 * truth, and replaying a card's events always gives the same state.
 */

export type CardPhase = "new" | "learning" | "review" | "relearning";

export interface CardState {
  phase: CardPhase;
  /** Index of the current learning or relearning step. */
  step: number;
  difficulty: number;
  stability: number;
  /** Learning and relearning: instant the next step is due. Review: start of the due day. 0 for new cards. */
  dueAt: number;
  /** Review: learning day the card is due. 0 otherwise. */
  dueDay: number;
  /** Last scheduled review interval in days (0 before the first graduation). */
  intervalDays: number;
  /** Instant of the last rating, 0 if never rated. */
  lastReviewAt: number;
  reps: number;
  lapses: number;
  suspended: boolean;
  leech: boolean;
  /** Learning day until whose end the card is buried, or null. */
  buriedDay: number | null;
  /** Learning day of the last rating made while the card was new (counts against today's new-card limits). */
  introducedDay: number | null;
}

export function newCardState(): CardState {
  return {
    phase: "new",
    step: 0,
    difficulty: 0,
    stability: 0,
    dueAt: 0,
    dueDay: 0,
    intervalDays: 0,
    lastReviewAt: 0,
    reps: 0,
    lapses: 0,
    suspended: false,
    leech: false,
    buriedDay: null,
    introducedDay: null,
  };
}

export const isLearningPhase = (state: CardState): boolean =>
  state.phase === "learning" || state.phase === "relearning";

export type CardStatus = "paused" | "suspended" | "buried" | "new" | "learning" | "due" | "scheduled";

/** What a card is today, for lists and badges. `paused` = its deck is paused. */
export function cardStatus(state: CardState | undefined, today: number, paused: boolean): CardStatus {
  if (paused) return "paused";
  if (!state || state.phase === "new")
    return state?.suspended ? "suspended" : state?.buriedDay === today ? "buried" : "new";
  if (state.suspended) return "suspended";
  if (state.buriedDay === today) return "buried";
  if (isLearningPhase(state)) return "learning";
  return state.dueDay <= today ? "due" : "scheduled";
}
