/**
 * A day of Termine as a calendar draws it: what takes a stretch of the day (`timed`: lectures, talks, exams), what is due at a
 * moment of it (`due`: deadlines and windows opening or closing), and what runs over it (`allDay`). A deadline at 12:00 is no
 * appointment from 12:00 to 13:00, so it never takes a block of the time axis.
 */
import { lastDay, type IsoDate, type ProgrammeCatalog } from "@studium-autopilot/core";
import { eventKindOf, isPhaseKind, timeRange, type DateKind, type Tone } from "../../ui/text";
import { eventPills, eventTitle } from "../model/events";
import { moduleShort } from "../model/moduleNames";
import type { CalendarDate } from "./calendarDates";
import { dateKey } from "./calendarDates";
import { eventsOn, minuteOn } from "./calendarModel";
import { lectureWords, type DayLecture } from "./dayLectures";

/** How long a date without an end is drawn: "ab 20:15". */
const OPEN_LENGTH = 60;
/** Where a day's axis ends: an earlier version saved own events until 24:30, which drew an hour of the next day. */
export const MIDNIGHT = 24 * 60;
/** The hours a day's axis always shows, as a timetable does: from a lone evening talk nobody saw where the day began. */
export const DAY_HOURS = { start: 8 * 60, end: 18 * 60 };

export interface TimedItem {
  key: string;
  day: IsoDate;
  start: number;
  end: number;
  /** "10:15–12:45", "20:15" without an end. */
  times: string;
  title: string;
  /** For a block too narrow for `title`: the module without its code. */
  short: string;
  /** "Vorlesung", "Prüfung": what kind of thing it is. */
  word: string;
  place: string | null;
  /** The room without what stands beside it in `place`. */
  room: string | null;
  group: string | null;
  states: readonly { label: string; tone: Tone }[];
  /** Falls out, or ticked off. */
  struck: boolean;
  moduleCode?: string;
  kind: DateKind | "lecture";
  /** One of a course's groups while the student's isn't known, or an optional date: may not concern them. */
  unsure: boolean;
  lecture?: DayLecture;
  date?: CalendarDate;
}

export interface DayItems {
  day: IsoDate;
  timed: readonly TimedItem[];
  due: readonly CalendarDate[];
  allDay: readonly CalendarDate[];
}

const KIND_WORD: Partial<Record<DateKind, string>> = { exam: "Prüfung" };

export function lectureItem(lecture: DayLecture, catalog: ProgrammeCatalog): TimedItem {
  const { series, session, ids } = lecture;
  const words = lectureWords(lecture, catalog);
  return {
    key: `${ids[0]}@${session.date}@${session.startMinute}`,
    day: session.date,
    start: session.startMinute,
    end: session.endMinute,
    times: words.times,
    title: words.title,
    short: series.moduleCode ? moduleShort(catalog, series.moduleCode) : series.title,
    word: words.kind,
    place: words.place || null,
    room: words.room,
    group: words.group,
    states: words.said ? [...words.states, { label: words.said, tone: "info" }] : words.states,
    struck: words.struck,
    ...(series.moduleCode ? { moduleCode: series.moduleCode } : {}),
    kind: "lecture",
    unsure: lecture.unsure,
    lecture,
  };
}

function dateItem(date: CalendarDate, day: IsoDate, done: boolean): TimedItem {
  const start = date.startMinute ?? 0;
  const kind = eventKindOf(date);
  const title = eventTitle(date);
  return {
    key: dateKey(date),
    day,
    start,
    end: Math.min(
      date.endMinute !== undefined && date.endMinute > start ? date.endMinute : start + OPEN_LENGTH,
      MIDNIGHT,
    ),
    times: timeRange(date.startMinute, date.endMinute),
    title,
    short: title,
    word: KIND_WORD[kind] ?? "",
    place: date.place ?? null,
    room: date.place ?? null,
    group: null,
    states: [...(done ? [{ label: "erledigt", tone: "good" as const }] : []), ...eventPills(date)],
    struck: done,
    ...(date.moduleCode ? { moduleCode: date.moduleCode } : {}),
    kind,
    unsure: date.optional,
    date,
  };
}

export function dayItems(
  day: IsoDate,
  events: readonly CalendarDate[],
  lectures: readonly DayLecture[],
  catalog: ProgrammeCatalog,
  done: (date: CalendarDate) => boolean,
): DayItems {
  const timed = lectures.map((lecture) => lectureItem(lecture, catalog));
  const due: CalendarDate[] = [];
  const allDay: CalendarDate[] = [];
  for (const event of eventsOn(events, day)) {
    const kind = eventKindOf(event);
    const oneDay = lastDay(event) === event.start;
    if (kind === "deadline") (event.start === day || lastDay(event) === day ? due : allDay).push(event);
    else if (!isPhaseKind(kind) && oneDay && event.startMinute !== undefined)
      timed.push(dateItem(event, day, done(event)));
    else allDay.push(event);
  }
  due.sort((a, b) => minuteOn(a, day) - minuteOn(b, day));
  return { day, timed: timed.sort((a, b) => a.start - b.start || b.end - a.end), due, allDay };
}

/** When the student is there: from the first item to the last that takes place, or null. */
export function daySpan({ timed }: DayItems): { start: number; end: number } | null {
  const held = timed.filter((item) => !item.struck);
  if (!held.length) return null;
  return { start: Math.min(...held.map((i) => i.start)), end: Math.max(...held.map((i) => i.end)) };
}
