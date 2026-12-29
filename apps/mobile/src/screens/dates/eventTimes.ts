/** The times a new date starts with. */

/** How long a date is until the student says otherwise, in minutes. */
const DEFAULT_LENGTH = 90;
/** 23:59: a date of one's own ends on its day. */
const DAY_END = 24 * 60 - 1;

/** When a date from `start` ends at first: an hour and a half later, at the latest at the end of the day (23:00 gave 24:30). */
export function defaultEnd(start: number): number {
  return Math.min(start + DEFAULT_LENGTH, DAY_END);
}
