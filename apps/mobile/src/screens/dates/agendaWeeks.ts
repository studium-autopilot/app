/** What comes after the selected day, week by week: "Diese Woche", "Nächste Woche", then by the week's days. */
import { addDays, daysBetween, mondayOf, type IsoDate } from "@studium-autopilot/core";
import { dateRange, joinParts } from "../../ui/text";
import type { CalendarDate } from "./calendarDates";

export interface AgendaDay {
  day: IsoDate;
  dates: readonly CalendarDate[];
}

export interface AgendaWeek {
  monday: IsoDate;
  label: string;
  days: readonly AgendaDay[];
}

function weekLabel(monday: IsoDate, today: IsoDate): string {
  const weeks = Math.round(daysBetween(mondayOf(today), monday) / 7);
  const range = dateRange(monday, addDays(monday, 6), today);
  const near = weeks === 0 ? "Diese Woche" : weeks === 1 ? "Nächste Woche" : weeks === -1 ? "Letzte Woche" : null;
  return near ? joinParts(near, range) : range;
}

/** `dates` in their own order, grouped by the day each stands under (`dayOf`) and that day's week. */
export function agendaWeeks(
  dates: readonly CalendarDate[],
  today: IsoDate,
  dayOf: (date: CalendarDate) => IsoDate,
): AgendaWeek[] {
  const weeks: { monday: IsoDate; label: string; days: { day: IsoDate; dates: CalendarDate[] }[] }[] = [];
  for (const date of dates) {
    const day = dayOf(date);
    const monday = mondayOf(day);
    let week = weeks[weeks.length - 1];
    if (week?.monday !== monday) {
      week = { monday, label: weekLabel(monday, today), days: [] };
      weeks.push(week);
    }
    const last = week.days[week.days.length - 1];
    if (last?.day === day) last.dates.push(date);
    else week.days.push({ day, dates: [date] });
  }
  return weeks;
}

/**
 * The day after which the agenda begins: the chosen one, whose own dates stand whole in its `panel`. An iPad's week has none and
 * shows two of a day's deadlines, so there the agenda holds the chosen day too: the third stood nowhere.
 */
export function agendaAfter(selected: IsoDate, panel: boolean): IsoDate {
  return panel ? selected : addDays(selected, -1);
}
