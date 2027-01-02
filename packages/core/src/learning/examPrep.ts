/**
 * Cards before a module's exam. New ones are spread so that all have been seen early enough to be learnt by then, whatever the
 * daily limit; a card that isn't learnt and would only come on the exam day or later comes in the last days before it. Learnt
 * cards stay out of the daily queue; a check asks first those least sure on the exam day (`check.ts`).
 */
import { fnv1a32 } from "../hash";
import type { CardState } from "./cardState";
import { learningDayStart } from "./day";
import type { CardId } from "./events";
import { reviewDay } from "./stage";

/** Days a new card needs to be learnt when it is always known (`goodPath`: 2 and 7 days, and one to spare). */
const SETTLE_DAYS = 10;
/** More new cards a day teach nobody more: each comes back several times in the days after. */
export const MOST_NEW_A_DAY = 40;
/** The days before the exam that take the cards which would come too late. */
const LAST_DAYS = 3;
/** A check looks ahead to an exam at most this many days away. */
export const CHECK_AHEAD_DAYS = 21;

/** New cards a day for `left` cards to be in before an exam `days` away; late, in the first half of what is left. 0 once it is here. */
export function newPerDay(left: number, days: number): number {
  if (days <= 0 || left <= 0) return 0;
  return Math.ceil(left / Math.max(days - SETTLE_DAYS, Math.ceil(days / 2)));
}

/** A review card not learnt yet whose next day would be `examDay` or later, moved before it; every other state as it is. */
export function beforeExam(state: CardState, cardId: CardId, examDay: number, dayStartHour: number): CardState {
  const next = reviewDay(state);
  const last = state.dueDay - state.intervalDays;
  if (next === null || next < examDay || last >= examDay - 1) return state;
  // Spread over the last days by the card's id, the same on every device.
  const early = fnv1a32(cardId) % LAST_DAYS;
  const dueDay = Math.max(last + 1, examDay - 1 - early);
  return { ...state, dueDay, intervalDays: dueDay - last, dueAt: learningDayStart(dueDay, dayStartHour) };
}
