/**
 * What a card is now, from its stored stats and the current time: worked out where the agent asks (on the server), so status,
 * due date and recall chance are current every day without the app uploading anything. A review card is due as the app's deck
 * page shows it (`learningView`'s `noteCards`): one not learnt yet on its `reviewDay`, at most a week after its last rating; a
 * learnt one never, it comes back only in a check.
 */
import { cardStatus, type CardState } from "../learning/cardState";
import { learningDay, learningDayStart } from "../learning/day";
import { recallChance } from "../learning/recall";
import { reviewDay } from "../learning/stage";
import { fromDayNumber } from "../time/isoDate";
import type { AgentCardNow, AgentCardStats } from "./types";

/** The stats as the scheduler's state; a review card's `dueAt` is the start of its due day, as the scheduler sets it. */
function cardState(stats: AgentCardStats, dayStartHour: number): CardState {
  return {
    phase: stats.phase,
    step: stats.step,
    difficulty: stats.difficulty,
    stability: stats.stability,
    dueAt: stats.dueAt ?? (stats.dueDay !== null ? learningDayStart(stats.dueDay, dayStartHour) : 0),
    dueDay: stats.dueDay ?? 0,
    intervalDays: stats.intervalDays,
    lastReviewAt: stats.lastReviewAt ?? 0,
    reps: stats.reps,
    lapses: stats.lapses,
    suspended: stats.suspended,
    leech: stats.leech,
    buriedDay: stats.buriedDay,
    introducedDay: stats.introducedDay,
  };
}

/**
 * The learning day a card is due, for the card and the index alike: a review card not learnt yet its `reviewDay`, a learning step
 * its day; null for new and learnt cards. Not before day 0, so a tuple that parses but no scheduler makes (an interval longer than
 * the days since 1970) still names a date.
 */
export function agentDueDay(state: CardState, dayStartHour: number): number | null {
  if (state.phase === "new") return null;
  if (state.phase !== "review") return learningDay(state.dueAt, dayStartHour);
  const day = reviewDay(state);
  return day !== null ? Math.max(0, day) : null;
}

/** `paused`: the card's deck is paused. `dayStartHour` from the index. */
export function deriveAgentCard(
  stats: AgentCardStats,
  paused: boolean,
  now: number,
  dayStartHour: number,
): AgentCardNow {
  const state = cardState(stats, dayStartHour);
  const today = learningDay(now, dayStartHour);
  const dueDay = agentDueDay(state, dayStartHour);
  const status = cardStatus(state, today, paused);
  return {
    // A learnt card's FSRS due day passing makes it no more due than the deck page shows it: due only on its review day.
    status:
      status === "due" || status === "scheduled" ? (dueDay !== null && dueDay <= today ? "due" : "scheduled") : status,
    due: dueDay !== null ? fromDayNumber(dueDay) : null,
    recall: recallChance(state, now, dayStartHour),
  };
}
