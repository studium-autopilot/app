/**
 * Turning an iCalendar time into Berlin wall time. Floating times and `Europe/Berlin` are Berlin (both producers are in
 * Tübingen and write Berlin); UTC converts via `core/time`; any other zone uses its VTIMEZONE in the file, which ILIAS writes
 * for the zone a student set there. A zone this can't place is unknown, never guessed.
 */
import {
  berlinToUtc,
  daysInMonth,
  isIsoDate,
  isoFromParts,
  toBerlin,
  toDayNumber,
  weekday,
  type BerlinTime,
  type IsoDate,
} from "@studium-autopilot/core";
import type { IcsDateTime, IcsObservance, IcsTimezone, IcsZone } from "./parse";

export type Timezones = ReadonlyMap<string, IcsTimezone>;

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

const UTC_NAMES = ["utc", "etc/utc", "gmt", "etc/gmt"];

const isBerlin = (zone: IcsZone) =>
  zone.kind === "floating" || (zone.kind === "tzid" && zone.tzid.toLowerCase() === "europe/berlin");

/** Whether times in this zone can be placed at all (so expansion can warn once instead of per occurrence). */
export function isKnownZone(zone: IcsZone, timezones: Timezones): boolean {
  if (zone.kind !== "tzid" || isBerlin(zone) || UTC_NAMES.includes(zone.tzid.toLowerCase())) return true;
  return offsetFromTimezone(timezones.get(zone.tzid), { date: "2026-01-01", minute: 0 }) !== null;
}

/** The instant (ms since 1970, UTC) of a wall time in `zone`, or null for an unknown zone. */
export function instantOf(date: IsoDate, minute: number, zone: IcsZone, timezones: Timezones): number | null {
  if (isBerlin(zone)) return berlinToUtc(date, minute);
  const wall = toDayNumber(date) * MS_PER_DAY + minute * MS_PER_MINUTE;
  if (zone.kind === "utc" || (zone.kind === "tzid" && UTC_NAMES.includes(zone.tzid.toLowerCase()))) return wall;
  if (zone.kind !== "tzid") return null;
  const offset = offsetFromTimezone(timezones.get(zone.tzid), { date, minute });
  return offset === null ? null : wall - offset * MS_PER_MINUTE;
}

export function berlinOf(value: IcsDateTime, timezones: Timezones): BerlinTime | null {
  if (value.minute === null) return { date: value.date, minute: 0 };
  if (isBerlin(value.zone)) return { date: value.date, minute: value.minute };
  const instant = instantOf(value.date, value.minute, value.zone, timezones);
  return instant === null ? null : toBerlin(instant);
}

/** The offset in force at a local wall time: that of the latest observance onset at or before it. */
function offsetFromTimezone(timezone: IcsTimezone | undefined, wall: { date: IsoDate; minute: number }): number | null {
  if (!timezone) return null;
  let best: { at: number; offset: number } | null = null;
  let earliest: { at: number; offset: number } | null = null;
  const target = toDayNumber(wall.date) * 1440 + wall.minute;
  for (const observance of timezone.observances) {
    const onsets = onsetsAround(observance, Number(wall.date.slice(0, 4)));
    if (onsets === null) return null;
    for (const at of onsets) {
      if (at <= target && (!best || at > best.at)) best = { at, offset: observance.offsetMinutes };
      if (!earliest || at < earliest.at) earliest = { at, offset: observance.offsetMinutes };
    }
  }
  return (best ?? earliest)?.offset ?? null;
}

const DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/**
 * Onsets of an observance in the year before, of and after `year`, in local minutes since 1970. Supports what zone definitions
 * use: a fixed start, RDATEs, and `FREQ=YEARLY;BYMONTH=m;BYDAY=nDD` (n from -1 to 5); anything else → null (zone unknown).
 */
function onsetsAround(observance: IcsObservance, year: number): number[] | null {
  const first = toDayNumber(observance.start.date) * 1440 + observance.start.minute;
  const onsets = [
    first,
    ...observance.rdates.map((r) => toDayNumber(r.date) * 1440 + (r.minute ?? observance.start.minute)),
  ];
  if (!observance.rrule) return onsets;
  const parts = Object.fromEntries(
    observance.rrule.split(";").map((part) => part.split("=").map((s) => s.trim().toUpperCase()) as [string, string]),
  );
  const byDay = /^([+-]?\d)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(parts.BYDAY ?? "");
  const month = Number(parts.BYMONTH);
  if (parts.FREQ !== "YEARLY" || !byDay || !(month >= 1 && month <= 12)) return null;
  const nth = Number(byDay[1] ?? 1);
  const day = DAYS.indexOf(byDay[2] ?? "") + 1;
  const until = parts.UNTIL === undefined ? Infinity : untilMinutes(parts.UNTIL);
  if (until === null) return null;
  for (const y of [year - 1, year, year + 1]) {
    const date = nthWeekday(y, month, day, nth);
    const at = date ? toDayNumber(date) * 1440 + observance.start.minute : null;
    if (at !== null && at >= first && at <= until) onsets.push(at);
  }
  return onsets;
}

/**
 * An observance rule's UNTIL in local minutes since 1970, its time of day included; null when unreadable (the zone is then
 * unknown). RFC 5545 writes it in UTC: the last onset happens at UNTIL in the offset before it, which is at most 14 hours off,
 * so UNTIL counts up to 14 hours later. Onsets are a year apart, so no later one gets in.
 */
function untilMinutes(text: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(text);
  if (!match) return null;
  const date = isoFromParts(Number(match[1]), Number(match[2]), Number(match[3]));
  if (!isIsoDate(date)) return null;
  const minute = match[4] === undefined ? 1439 : Number(match[4]) * 60 + Number(match[5]);
  return toDayNumber(date) * 1440 + minute + (match[7] ? 14 * 60 : 0);
}

function nthWeekday(year: number, month: number, day: number, nth: number): IsoDate | null {
  if (nth > 0) {
    const first = isoFromParts(year, month, 1);
    const date = isoFromParts(year, month, 1 + ((day - weekday(first) + 7) % 7) + (nth - 1) * 7);
    return isIsoDate(date) ? date : null;
  }
  const length = daysInMonth(year, month);
  const last = isoFromParts(year, month, length);
  const date = isoFromParts(year, month, length - ((weekday(last) - day + 7) % 7) + (nth + 1) * 7);
  return isIsoDate(date) ? date : null;
}
