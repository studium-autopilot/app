/**
 * Wall-clock time in Tübingen (Europe/Berlin), computed without `Intl`, which Hermes doesn't fully support. All study data
 * (lectures, deadlines, exams) is Berlin wall-clock time; the app converts to instants only for notifications.
 *
 * EU summer time: from the last Sunday of March, 01:00 UTC, to the last Sunday of October, 01:00 UTC (UTC+2), otherwise UTC+1.
 */
import { addDays, daysInMonth, fromDayNumber, isoFromParts, toDayNumber, weekday, type IsoDate } from "./isoDate";

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

/** A point in Berlin wall-clock time: calendar day plus minutes after midnight (0–1439). */
export interface BerlinTime {
  date: IsoDate;
  minute: number;
}

/** Injected wherever "now" matters, so tests can fix the time. */
export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

function lastSundayUtcMs(year: number, month: number): number {
  const lastDay = isoFromParts(year, month, daysInMonth(year, month));
  const sunday = addDays(lastDay, -(weekday(lastDay) % 7));
  return toDayNumber(sunday) * MS_PER_DAY + 60 * MS_PER_MINUTE;
}

/** Offset of Berlin time from UTC at an instant, in minutes: 60 in winter, 120 in summer. */
export function berlinOffsetMinutes(utcMs: number): 60 | 120 {
  const year = new Date(utcMs).getUTCFullYear();
  return utcMs >= lastSundayUtcMs(year, 3) && utcMs < lastSundayUtcMs(year, 10) ? 120 : 60;
}

export function toBerlin(utcMs: number): BerlinTime {
  const local = utcMs + berlinOffsetMinutes(utcMs) * MS_PER_MINUTE;
  const dayNumber = Math.floor(local / MS_PER_DAY);
  return { date: fromDayNumber(dayNumber), minute: Math.floor((local - dayNumber * MS_PER_DAY) / MS_PER_MINUTE) };
}

/**
 * A clock on `date` (Berlin) at the real time of day, running on from there: a simulator screenshot set to the exam season
 * (`-saDate`, docs/demo.md). Everything that hangs on the injected clock, the demo world included, moves with it.
 */
export function clockOn(date: IsoDate, base: Clock = systemClock): Clock {
  const start = base.now();
  const offset = berlinToUtc(date, toBerlin(start).minute) + (start % MS_PER_MINUTE) - start;
  return { now: () => base.now() + offset };
}

export function berlinToday(clock: Clock): IsoDate {
  return toBerlin(clock.now()).date;
}

/**
 * Berlin wall-clock time → instant. In the spring gap (02:00–02:59 doesn't exist) the result moves forward by an hour; in the
 * repeated autumn hour the earlier (summer-time) instant wins.
 */
export function berlinToUtc(date: IsoDate, minute: number): number {
  const wall = toDayNumber(date) * MS_PER_DAY + minute * MS_PER_MINUTE;
  const summer = wall - 120 * MS_PER_MINUTE;
  if (berlinOffsetMinutes(summer) === 120) return summer;
  return wall - 60 * MS_PER_MINUTE;
}

const CLOCK_PATTERN = /^(\d{1,2}):(\d{2})$/;

/** "9:15" or "09:15" → 555; "24:00" → 1440 (end of the day); anything else → null. */
export function parseClock(value: string): number | null {
  const match = CLOCK_PATTERN.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes !== 0)) return null;
  return hours * 60 + minutes;
}

/** 555 → "09:15". */
export function formatClock(minute: number): string {
  const hours = Math.floor(minute / 60);
  return `${String(hours).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}
