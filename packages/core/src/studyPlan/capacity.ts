/**
 * How much a week can carry, as a share of a normal week: Monday to Friday without breaks and days off; a week entirely off
 * still counts 30 % (people revise in breaks). The student's "less time" factor for a week multiplies that.
 */
import { addDays, type IsoDate } from "../time/isoDate";
import type { Break } from "./types";

export const MIN_CAPACITY = 0.3;

export function workingDays(monday: IsoDate, breaks: readonly Break[], daysOff: readonly IsoDate[]): number {
  const off = new Set(daysOff);
  let count = 0;
  for (let i = 0; i < 5; i++) {
    const day = addDays(monday, i);
    if (!off.has(day) && !breaks.some((b) => b.from <= day && day <= b.to)) count++;
  }
  return count;
}

export function weekCapacity(
  monday: IsoDate,
  breaks: readonly Break[],
  daysOff: readonly IsoDate[],
  factor = 1,
): number {
  return Math.max(MIN_CAPACITY, workingDays(monday, breaks, daysOff) / 5) * factor;
}
