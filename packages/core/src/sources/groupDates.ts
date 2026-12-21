/**
 * Dates for the parallel groups of one weekday (central `fuer`): a Tutoriumsblatt is due a day and a half before one's tutorial,
 * so the Tuesday groups hand in on Sunday and the Wednesday groups on Monday, each weekday as its own entry under its own title.
 * One sheet is those dates of one title for one week's tutorials (`sheetsOf`): the same title a week later is another sheet.
 * The student keeps their own group's date: the group Alma's timetable lists, their ILIAS group or the one they picked
 * (`CourseGroups.mine`), as the timetable and Alma's course windows count it. While their group isn't known (none yet, or one
 * Alma cancelled, after which they attend another: `knowsGroup`; or Alma has their groups on two weekdays: `almaWeekdays`)
 * every weekday's date stays, marked `unsure`, so the screens can say why there are several; only the earliest of them reminds
 * (`firstUnsure`), since a reminder too early is never one too late. Those dates are one hand-in (`unsureSiblings`): a tick on
 * one is a tick on the sheet. Not where a sheet has two dates for one weekday's groups (two sheets under a title without their
 * number, a holiday move into the next week): which of them go together is unclear, so each of its dates stands alone. A student who attends none of the course's groups (`NO_GROUP`) keeps none. Where their weekday
 * has no date of its own (the source missed a group), every date stays, unsure: nothing goes silently.
 */
import type { StudyEvent } from "../events/types";
import { semesterOfDate } from "../study/semester/semesterName";
import type { Timetable } from "../study/timetable/sessions";
import { titleKey } from "../text";
import { addDays, weekday, type IsoDate } from "../time/isoDate";
import { keyOf, type CourseGroups } from "./myGroups";

/** The student's group's ISO weekday per course (`CourseGroups.key`); null: they attend none of its groups. Absent: unknown. */
export type MyGroupDays = ReadonlyMap<string, number | null>;

/**
 * Whether the student's group of a course is known: one Alma lists, ILIAS names or they picked, and not one Alma cancelled. The
 * student attends another group then, which the app asks them to pick, so the cancelled group's weekday is no longer theirs.
 */
function knowsGroup(course: CourseGroups): boolean {
  return course.mine !== null && !course.mine.cancelled;
}

/** The course whose group would settle a date "je nach Gruppe": while the student's group isn't known and they haven't declined it. */
export function courseToPick(event: StudyEvent, courses: readonly CourseGroups[]): CourseGroups | undefined {
  if (!event.forGroups?.unsure) return undefined;
  const key = groupCourseKey(event);
  return courses.find((course) => course.key === key && !knowsGroup(course) && !course.declined);
}

export function myGroupDays(courses: readonly CourseGroups[], alma: Timetable): MyGroupDays {
  const days = new Map<string, number | null>();
  for (const course of courses) {
    const mine = knowsGroup(course) ? course.mine : null;
    if (course.declined) days.set(course.key, null);
    if (!mine) continue;
    const found =
      mine.via === "alma"
        ? almaWeekdays(course, alma)
        : new Set(course.offers.filter((offer) => offer.seriesId === mine.seriesId).map((offer) => offer.weekday));
    const [day] = found;
    if (found.size === 1 && day !== undefined) days.set(course.key, day);
  }
  return days;
}

/**
 * The weekdays Alma's timetable has the student's groups of a course on: the sessions of every Alma series of its module, kind and
 * semester. Alma lists only the groups they are registered for, so each is theirs: two groups (or one meeting on two weekdays)
 * name no single weekday, and the course's dates stay as while the group isn't known. Keeping one group's alone could drop the
 * date of the group they attend; keeping every date drops none, and its first open one rings.
 */
function almaWeekdays(course: CourseGroups, alma: Timetable): Set<number> {
  const mine = new Set(
    alma.series
      .filter(
        (series) =>
          series.moduleCode !== undefined &&
          keyOf({ semester: series.semester, moduleCode: series.moduleCode, kind: series.kind }) === course.key,
      )
      .map((series) => series.id),
  );
  return new Set(alma.sessions.filter((session) => mine.has(session.seriesId)).map((session) => weekday(session.date)));
}

/** Remarks in brackets at the end of a title: "(Tutorium Di)", "(abgesagt)". */
const REMARKS = /(?:\s*\([^()]*\))+\s*$/;

/** What every week's sheet of one title shares: semester, module, kind of group and the title without its remarks. */
function titleOf(event: StudyEvent): string | undefined {
  if (!event.forGroups || event.moduleCode === undefined) return undefined;
  return [
    semesterOfDate(event.start),
    event.moduleCode,
    event.forGroups.kind,
    titleKey(event.title.replace(REMARKS, "")),
  ].join("|");
}

/** The course whose group decides a date for one weekday's groups (`CourseGroups.key`): the group picker's. */
export function groupCourseKey(event: StudyEvent): string | undefined {
  if (!event.forGroups || event.moduleCode === undefined) return undefined;
  return keyOf({ semester: semesterOfDate(event.start), moduleCode: event.moduleCode, kind: event.forGroups.kind });
}

/**
 * The weekday a course's week of tutorials starts on: the one after the longest pause between its tutorial weekdays (Tuesday to
 * Thursday: Tuesday; Saturday and Monday: Saturday), among equal pauses the first from Monday on.
 */
function firstTutorialDay(days: ReadonlySet<number>): number {
  const sorted = [...days].sort((a, b) => a - b);
  let first = sorted[0] ?? 1;
  let longest = 0;
  sorted.forEach((day, i) => {
    const before = sorted[(i + sorted.length - 1) % sorted.length] ?? day;
    const pause = (day - before + 7) % 7 || 7;
    if (pause > longest) [first, longest] = [day, pause];
  });
  return first;
}

interface Sheet {
  /** The day the week of tutorials the sheet is for starts: the course's first tutorial weekday (`firstTutorialDay`). */
  week: IsoDate;
  dates: StudyEvent[];
}

/**
 * Each sheet's dates per tutorial weekday, by `groupDateKey`: one title's dates for one week's tutorials. A date is for the
 * tutorial on its weekday next from its day on (a sheet is due before one's tutorial), and that tutorial's week starts on the
 * course's first tutorial weekday. So the same title a week later is another sheet, and a sheet due across a weekend (on Sunday,
 * Monday and Tuesday, or for tutorials on Saturday and Monday) stays one.
 */
function sheetsOf(events: readonly StudyEvent[]): Map<string, Sheet> {
  const weekdays = new Map<string, Set<number>>();
  for (const event of events) {
    const course = groupCourseKey(event);
    if (course !== undefined && event.forGroups)
      weekdays.set(course, (weekdays.get(course) ?? new Set()).add(event.forGroups.weekday));
  }
  const firstDays = new Map([...weekdays].map(([course, days]) => [course, firstTutorialDay(days)]));
  const sheets = new Map<string, Sheet>();
  for (const event of events) {
    const title = titleOf(event);
    const course = groupCourseKey(event);
    const first = course === undefined ? undefined : firstDays.get(course);
    if (title === undefined || first === undefined || !event.forGroups) continue;
    const day = event.forGroups.weekday;
    const tutorial = addDays(event.start, (day - weekday(event.start) + 7) % 7);
    const week = addDays(tutorial, -((day - first + 7) % 7));
    const key = `${title}|${week}`;
    const sheet = sheets.get(key) ?? { week, dates: [] };
    sheet.dates.push(event);
    sheets.set(key, sheet);
  }
  return sheets;
}

/**
 * Which sheet a date `forMyGroups` marked unsure is one of: the same for every weekday's date of one hand-in, and only for those;
 * none for a date that stands alone (`unsure`).
 */
export function groupDateKey(event: StudyEvent): string | undefined {
  const week = event.forGroups?.unsure?.week;
  const title = titleOf(event);
  return week === undefined || title === undefined ? undefined : `${title}|${week}`;
}

/**
 * A date while the student's group isn't known: unsure, with its sheet's week (`groupDateKey`), or without one where its sheet has
 * two dates for one weekday's groups: those aren't one hand-in, and a tick on one would reach the other.
 */
function unsure(date: StudyEvent, { week, dates }: Sheet): StudyEvent {
  if (!date.forGroups) return date;
  const alone = new Set(dates.map((other) => other.forGroups?.weekday)).size < dates.length;
  return { ...date, forGroups: { ...date.forGroups, unsure: alone ? {} : { week } } };
}

/** The dates for the student's own groups, in their order; see the file's comment. */
export function forMyGroups(events: readonly StudyEvent[], days: MyGroupDays): StudyEvent[] {
  const sheets = sheetsOf(events);
  if (sheets.size === 0) return [...events];
  const shown = new Map<StudyEvent, StudyEvent | null>();
  for (const sheet of sheets.values()) {
    const { dates } = sheet;
    const key = dates[0] && groupCourseKey(dates[0]);
    if (key === undefined) continue;
    const day = days.get(key);
    const mine = typeof day === "number" ? dates.filter((date) => date.forGroups?.weekday === day) : [];
    for (const date of dates) {
      if (day === null || (mine.length > 0 && !mine.includes(date))) shown.set(date, null);
      else if (mine.length === 0) shown.set(date, unsure(date, sheet));
    }
  }
  return events.flatMap((event) => {
    const replaced = shown.get(event);
    return replaced === undefined ? [event] : replaced === null ? [] : [replaced];
  });
}

/**
 * Each unsure date's sheet (`forMyGroups`): the other weekdays' dates of it among `events`. While the student's group isn't known
 * they are one hand-in, so a tick on one counts for all (`sameSubmission`).
 */
export function unsureSiblings(events: readonly StudyEvent[]): ReadonlyMap<string, readonly StudyEvent[]> {
  const sheets = new Map<string, StudyEvent[]>();
  for (const event of events) {
    const key = groupDateKey(event);
    if (key !== undefined) sheets.set(key, [...(sheets.get(key) ?? []), event]);
  }
  const siblings = new Map<string, StudyEvent[]>();
  for (const dates of sheets.values())
    for (const date of dates)
      siblings.set(
        date.id,
        dates.filter((other) => other !== date),
      );
  return siblings;
}

/**
 * Of the items whose date is `unsure` (`forMyGroups`), only the first of each sheet stays, by its last day and then its time;
 * every other item stays as it is. The reminders ring that one: the student's own may come later, never earlier.
 */
export function firstUnsure<T>(
  items: readonly T[],
  date: (item: T) => { event: StudyEvent; day?: IsoDate | undefined; minute?: number | undefined },
): T[] {
  const first = new Map<string, { item: T; day: IsoDate; minute: number }>();
  for (const item of items) {
    const { event, day = event.start, minute = 0 } = date(item);
    const key = groupDateKey(event);
    if (key === undefined) continue;
    const known = first.get(key);
    if (!known || day < known.day || (day === known.day && minute < known.minute))
      first.set(key, { item, day, minute });
  }
  return items.filter((item) => {
    const key = groupDateKey(date(item).event);
    return key === undefined || first.get(key)?.item === item;
  });
}
