/**
 * What the learning options mean for one card: the days between its reviews when it is always answered "Gut", from its first day
 * until it is learnt (`stage.ts`). The scheduler itself answers, without fuzz, so the options sheet never promises another path
 * than the one the cards take.
 */
import { newCardState } from "./cardState";
import { learningDay, learningDayStart } from "./day";
import type { SchedulingOptions } from "./options";
import { rateCard } from "./scheduler";
import { isLearnt, reviewGapDays } from "./stage";

const MS_PER_HOUR = 3_600_000;
const START_DAY = 20_000;
/** More ratings than any setting needs; a guard, not a limit students meet. */
const MOST_RATINGS = 60;

export function goodPath(options: SchedulingOptions): number[] {
  const plain: SchedulingOptions = { ...options, fuzz: false };
  const gaps: number[] = [];
  let state = newCardState();
  let now = learningDayStart(START_DAY, options.dayStartHour) + 6 * MS_PER_HOUR;
  for (let i = 0; i < MOST_RATINGS; i++) {
    state = rateCard(state, 3, { cardId: "path", options: plain, now });
    if (isLearnt(state)) break;
    const review = reviewGapDays(state);
    const next = review === null ? state.dueAt : now + review * 24 * MS_PER_HOUR;
    // A learning step of days ("1m 7d") is a wait like any other; one of minutes is the same day.
    const gap = review ?? learningDay(next, options.dayStartHour) - learningDay(now, options.dayStartHour);
    if (gap > 0) gaps.push(gap);
    now = next;
  }
  return gaps;
}
