/**
 * What the learning options mean for one card: the days between its reviews when it is always answered "Gut", from its first day
 * until it is learnt (`stage.ts`). The scheduler itself answers, without fuzz, so the options sheet never promises another path
 * than the one the cards take.
 */
import { newCardState } from "./cardState";
import { learningDayStart } from "./day";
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
    const gap = reviewGapDays(state);
    if (gap !== null) gaps.push(gap);
    now = gap === null ? state.dueAt : now + gap * 24 * MS_PER_HOUR;
  }
  return gaps;
}
