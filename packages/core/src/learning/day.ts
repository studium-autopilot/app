/**
 * Learning days: a day starts at `dayStartHour` Berlin wall time (4 by default, as in Anki), so a session after midnight still
 * counts for the evening before. Day numbers are days since 1970-01-01 of that Berlin date, so DST changes never make a day
 * longer or shorter in the count.
 *
 * Berlin's offset changes and the day start both fall on whole UTC hours, so the learning day is constant within a UTC hour.
 * Both functions are memoised per hour: a replay of thousands of ratings would otherwise spend most of its time in date
 * arithmetic.
 */
import { berlinToUtc, toBerlin } from "../time/berlin";
import { addDays, fromDayNumber, toDayNumber } from "../time/isoDate";

export const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const CACHE_LIMIT = 50_000;

const dayCache = new Map<number, number>();
const startCache = new Map<number, number>();

function remember(cache: Map<number, number>, key: number, value: number): number {
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, value);
  return value;
}

export function learningDay(utcMs: number, dayStartHour: number): number {
  const key = Math.floor(utcMs / MS_PER_HOUR) * 24 + dayStartHour;
  const cached = dayCache.get(key);
  if (cached !== undefined) return cached;
  const local = toBerlin(utcMs);
  const date = local.minute < dayStartHour * 60 ? addDays(local.date, -1) : local.date;
  return remember(dayCache, key, toDayNumber(date));
}

/** The instant a learning day begins. */
export function learningDayStart(day: number, dayStartHour: number): number {
  const key = day * 24 + dayStartHour;
  const cached = startCache.get(key);
  if (cached !== undefined) return cached;
  return remember(startCache, key, berlinToUtc(fromDayNumber(day), dayStartHour * 60));
}
