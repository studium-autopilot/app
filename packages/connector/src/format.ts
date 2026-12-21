/**
 * Time as agents read it: dates `YYYY-MM-DD`, clock times `HH:MM`, both Berlin wall time, and instants as Berlin local time with
 * its offset (`2026-11-17T14:02+01:00`). A model given UTC converted it wrongly; local time with the offset it reads right.
 */
import {
  addDays,
  berlinOffsetMinutes,
  berlinToday,
  formatClock,
  isIsoDate,
  toBerlin,
  weekday,
  type Clock,
  type IsoDate,
} from "@studium-autopilot/core";
import { MONTHS, WEEKDAYS } from "./text";

export function instant(ms: number): string {
  const { date, minute } = toBerlin(ms);
  const offset = berlinOffsetMinutes(ms) / 60;
  return `${date}T${formatClock(minute)}+0${offset}:00`;
}

/** 1440 is the end of the day, as ILIAS writes a deadline at midnight. */
export const clock = (minute: number) => (minute >= 1440 ? "24:00" : formatClock(minute));

export const weekdayOf = (date: IsoDate) => WEEKDAYS[weekday(date) - 1] ?? "";

/** "Fri 13 Nov", for sentences. */
export function dayLabel(date: IsoDate): string {
  return `${weekdayOf(date)} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1] ?? ""}`;
}

/** `today`, `tomorrow` or a date; anything else is null. */
export function readDay(value: string, now: Clock): IsoDate | null {
  const text = value.trim().toLowerCase();
  const today = berlinToday(now);
  if (text === "today" || text === "heute") return today;
  if (text === "tomorrow" || text === "morgen") return addDays(today, 1);
  return isIsoDate(text) ? text : null;
}
