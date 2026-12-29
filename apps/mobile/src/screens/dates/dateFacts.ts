/** What a date's row says under its title, beside the day its list or head already names. */
import { daysBetween, lastDay, type IsoDate, type ProgrammeCatalog } from "@studium-autopilot/core";
import { distance, eventKindOf, shortDate, time } from "../../ui/text";
import { eventTitle } from "../model/events";
import { moduleShort } from "../model/moduleNames";
import type { CalendarDate } from "./calendarDates";

/** How far ahead a row counts the days: later, the week's head says when. */
const COUNTS_DAYS = 14;

/** "in 2 Tagen", "morgen"; nothing for today, under a head that says so, or far off. */
export function countdown(day: IsoDate, today: IsoDate): string | null {
  const days = daysBetween(today, day);
  return days > 0 && days <= COUNTS_DAYS ? distance(day, today) : null;
}

/** The clock time that counts on `day`, for the row's end: a deadline's, a talk's start. */
export function clockOn(date: CalendarDate, day: IsoDate): string | null {
  const closes = eventKindOf(date) === "deadline" && day === lastDay(date) && day > date.start;
  const minute = closes ? date.endMinute : date.startMinute;
  return minute === undefined ? null : time(minute);
}

/** How long it lasts: "bis 19:30", a period's "bis Do 19.11.", a window that opens that day "öffnet · bis Mo 18.01.". */
export function lasting(date: CalendarDate, day: IsoDate, today: IsoDate): string | null {
  const end = lastDay(date);
  if (end > day) {
    const until = `bis ${shortDate(end, today)}`;
    return eventKindOf(date) === "deadline" && day === date.start ? `öffnet, ${until}` : until;
  }
  if (eventKindOf(date) === "deadline" || date.startMinute === undefined || date.endMinute === undefined) return null;
  return end === date.start ? `bis ${time(date.endMinute)}` : null;
}

/** The module by its short name, unless the title says it already ("Zwischentest 2 S100 Mathe"). */
export function moduleWord(date: CalendarDate, catalog: ProgrammeCatalog): string | null {
  const code = date.moduleCode;
  if (!code) return null;
  const name = moduleShort(catalog, code);
  // Punctuation between words too: "Übung zu Jahresabschluss, Gruppe 3".
  const title = ` ${eventTitle(date).replace(/[,:;()„“]/g, " ")} `;
  if (title.includes(` ${name} `)) return null;
  return title.includes(` ${code} `) || name === code
    ? name === code && title.includes(` ${code} `)
      ? null
      : name
    : `${code} ${name}`;
}
