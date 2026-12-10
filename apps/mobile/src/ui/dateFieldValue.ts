/**
 * The values of the browser's date and time fields (`DateTimeRow.web.tsx`): a day as `YYYY-MM-DD` (an `IsoDate`), a time as
 * `HH:MM` (core's `formatClock`), and "" while the student is still typing one. Its own file, without React, so it is tested in Node.
 */
import { isIsoDate, type IsoDate } from "@studium-autopilot/core";

/**
 * A date field's whole value as a day; null while it is half typed. Day and month half typed leave the field "", but a year
 * typed digit by digit is a value at each digit ("0002-12-05", "0020-12-05", "0202-12-05"): only years a study can have count.
 */
export function fieldDay(value: string): IsoDate | null {
  const match = /^(\d{4})-\d{2}-\d{2}$/.exec(value);
  const year = Number(match?.[1]);
  return match && year >= FIRST_YEAR && year <= LAST_YEAR && isIsoDate(value) ? value : null;
}

/** The years a date field takes (`fieldDay`). */
const FIRST_YEAR = 1900;
const LAST_YEAR = 2199;

/** A time field's whole value (seconds, which it may add, dropped) in minutes after midnight; null while it isn't one. */
export function fieldMinute(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::\d{2}(?:\.\d+)?)?$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
