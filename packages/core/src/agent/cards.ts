/**
 * A deck's statistics as the agent reads them: the numbers the deck's statistics screen shows, taken from the same
 * `collectionStats` result and never counted again. The ratings of the last 7 and 30 learning days are sums of its history's
 * last days, as the heatmap's line sums them (`historySummary`); the last learning day is the newest of those days with a rating,
 * dated as the heatmap dates it.
 */
import type { CollectionStats, HistoryDay } from "../learning/stats";
import { fromDayNumber } from "../time/isoDate";
import type { AgentDeckStats, AgentRatings } from "./types";

const ratings = (days: readonly HistoryDay[]): AgentRatings => ({
  total: days.reduce((sum, day) => sum + day.reviews, 0),
  correct: days.reduce((sum, day) => sum + day.correct, 0),
});

/** `stats` of one deck, whose history ends on learning day `today` (`learningDay`, the day the statistics were counted for). */
export function agentDeckStats(stats: CollectionStats, today: number): AgentDeckStats {
  const { history, inventory, retention } = stats;
  let last = history.length - 1;
  while (last >= 0 && !(history[last] as HistoryDay).reviews) last--;
  return {
    cards: {
      new: inventory.new,
      learning: inventory.learning,
      young: inventory.young,
      mature: inventory.mature,
      suspended: inventory.suspended,
      paused: inventory.paused,
    },
    ratings: { days7: ratings(history.slice(-7)), days30: ratings(history.slice(-30)) },
    recall: { total: retention.total, correct: retention.correct },
    leeches: stats.leeches,
    ...(last >= 0 ? { lastDay: fromDayNumber(today - (history.length - 1 - last)) } : {}),
  };
}
