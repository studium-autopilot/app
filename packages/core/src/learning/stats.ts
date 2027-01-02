/**
 * Numbers for a deck or the whole collection: ratings per learning day for the last 26 weeks (today last) and the days in a row
 * with ratings, recall rate of reviews in the last 30 days, the inventory by phase, leeches and a 31-day forecast. Paused decks
 * count apart and stay out of the forecast; leeches are a mark across the inventory. "Mature" is learnt (`stage.ts`): learnt cards
 * come only in a check, so they stay out of the forecast too, and the others count on the day "Lernen" brings them.
 */
import { isLearningPhase, type CardState } from "./cardState";
import { learningDay } from "./day";
import type { CardId } from "./events";
import type { ReviewEntry } from "./replay";
import { isLearnt, reviewDay } from "./stage";

export const RECALL_DAYS = 30;
export const FORECAST_DAYS = 31;
export const HISTORY_DAYS = 26 * 7;

export interface StatsCard {
  id: CardId;
  paused: boolean;
}

/** The ratings of one learning day. */
export interface HistoryDay {
  /** Different cards rated: a card that went round its learning steps counts once. */
  cards: number;
  /** Ratings. */
  reviews: number;
  /** Ratings other than Again. */
  correct: number;
  /** First ratings of new cards. */
  newCards: number;
  ms: number;
}

export interface CollectionStats {
  /** The last entry of `history`. */
  today: HistoryDay;
  /** `HISTORY_DAYS` learning days, the oldest first, today last. */
  history: HistoryDay[];
  /** Learning days in a row with ratings up to today; today without ratings yet doesn't end the row. */
  streak: number;
  /** Ratings of review cards in the last 30 days that weren't Again. */
  retention: { correct: number; total: number };
  /** `young`: review cards not learnt yet; `mature`: learnt (`stage.ts`). */
  inventory: { new: number; learning: number; young: number; mature: number; suspended: number; paused: number };
  leeches: number;
  /** Cards due per day, index 0 = today (including overdue). */
  forecast: number[];
}

export function collectionStats(
  cards: readonly StatsCard[],
  states: ReadonlyMap<CardId, CardState>,
  reviews: readonly ReviewEntry[],
  today: number,
  dayStartHour: number,
): CollectionStats {
  const ids = new Set(cards.map((c) => c.id));
  const history = Array.from({ length: HISTORY_DAYS }, (): HistoryDay => ({
    cards: 0,
    reviews: 0,
    correct: 0,
    newCards: 0,
    ms: 0,
  }));
  const stats: CollectionStats = {
    today: history[HISTORY_DAYS - 1]!,
    history,
    streak: 0,
    retention: { correct: 0, total: 0 },
    inventory: { new: 0, learning: 0, young: 0, mature: 0, suspended: 0, paused: 0 },
    leeches: 0,
    forecast: Array.from({ length: FORECAST_DAYS }, () => 0),
  };
  const seen = new Set<string>();
  for (const r of reviews) {
    if (!ids.has(r.cardId)) continue;
    const ago = today - r.day;
    const day = ago >= 0 ? history[HISTORY_DAYS - 1 - ago] : undefined;
    if (day) {
      const key = `${r.day}:${r.cardId}`;
      if (!seen.has(key)) day.cards++;
      seen.add(key);
      day.reviews++;
      if (r.rating > 1) day.correct++;
      if (r.phaseBefore === "new") day.newCards++;
      day.ms += r.durationMs;
    }
    if (r.phaseBefore !== "review" || ago < 0 || ago >= RECALL_DAYS) continue;
    stats.retention.total++;
    if (r.rating > 1) stats.retention.correct++;
  }
  const forecastAt = (days: number) => {
    const index = Math.max(0, days);
    if (index < FORECAST_DAYS) stats.forecast[index] = (stats.forecast[index] ?? 0) + 1;
  };
  let i = history[HISTORY_DAYS - 1]!.reviews ? HISTORY_DAYS - 1 : HISTORY_DAYS - 2;
  while (i >= 0 && history[i]!.reviews) {
    stats.streak++;
    i--;
  }
  for (const card of cards) {
    const state = states.get(card.id);
    if (state?.leech && !state.suspended) stats.leeches++;
    if (card.paused) stats.inventory.paused++;
    else if (state?.suspended) stats.inventory.suspended++;
    else if (!state || state.phase === "new") stats.inventory.new++;
    else if (isLearningPhase(state)) {
      stats.inventory.learning++;
      forecastAt(learningDay(state.dueAt, dayStartHour) - today);
    } else {
      if (isLearnt(state)) stats.inventory.mature++;
      else {
        stats.inventory.young++;
        forecastAt((reviewDay(state) ?? state.dueDay) - today);
      }
    }
  }
  return stats;
}
