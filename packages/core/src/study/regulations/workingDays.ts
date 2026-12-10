/**
 * Working days (Werktage) as the general parts count them for withdrawals and certificates: Monday to Friday, or to Saturday
 * where the ordinance counts it, without the statutory public holidays of Baden-Württemberg. Days the university closes
 * without a holiday (24 and 31 December) stay working days: no ordinance exempts them.
 */
import { addDays, isoFromParts, weekday, type IsoDate } from "../../time/isoDate";
import { easterSunday } from "../semester/estimate";

const cache = new Map<number, ReadonlySet<IsoDate>>();

/** The statutory public holidays of Baden-Württemberg in a year. */
export function publicHolidays(year: number): ReadonlySet<IsoDate> {
  const known = cache.get(year);
  if (known) return known;
  const easter = easterSunday(year);
  const days = new Set<IsoDate>([
    isoFromParts(year, 1, 1),
    isoFromParts(year, 1, 6),
    addDays(easter, -2),
    addDays(easter, 1),
    isoFromParts(year, 5, 1),
    addDays(easter, 39),
    addDays(easter, 50),
    addDays(easter, 60),
    isoFromParts(year, 10, 3),
    isoFromParts(year, 11, 1),
    isoFromParts(year, 12, 25),
    isoFromParts(year, 12, 26),
  ]);
  cache.set(year, days);
  return days;
}

export function isWorkingDay(date: IsoDate, saturdayCounts: boolean): boolean {
  const day = weekday(date);
  if (day === 7 || (day === 6 && !saturdayCounts)) return false;
  return !publicHolidays(Number(date.slice(0, 4))).has(date);
}

/** The `n`th working day before `date` (n ≥ 1), or after it for a negative `n`; `date` itself never counts. */
export function workingDaysFrom(date: IsoDate, n: number, saturdayCounts: boolean): IsoDate {
  const step = n > 0 ? -1 : 1;
  let day = date;
  for (let left = Math.abs(n); left > 0; ) {
    day = addDays(day, step);
    if (isWorkingDay(day, saturdayCounts)) left--;
  }
  return day;
}
