/**
 * Alma's enrollment windows of the central courses (`CourseSeries.enrollment`) as registration events (`EventData.courseWindows`),
 * so Anmeldungen, the reminders and the date sheets read them like every other window (`registrations`). Only for courses the
 * student takes, of this semester or the next: by the timetable's rule in the course's semester (`takesCourse`), or because their
 * Alma timetable lists the course; never a course whose groups they declined or that they hid ("Besuche ich nicht").
 * One event per course and window. A window every group of the course carries is the course's (the export puts the course's on
 * each group without its own); one only some groups carry is each of those groups' own, and once the student chose a group, only
 * that group's own windows stay. Each names the course it enrolls in (`enrollsIn`), so one tick counts for all its windows.
 */
import type { CourseSeries, RegistrationWindow, StudyEvent } from "../events/types";
import { shortHash } from "../hash";
import { nextSemester, semesterOfDate } from "../study/semester/semesterName";
import type { Timetable } from "../study/timetable/sessions";
import { titleKey } from "../text";
import type { IsoDate } from "../time/isoDate";
import { NO_GROUP } from "./myGroups";
import { takesCourse, type SeriesRelevanceData } from "./relevantSeries";

export interface CourseRegistrationInput {
  central: Timetable;
  /** The student's Alma timetable: a course listed there is theirs whatever the plan says. */
  alma: Timetable;
  relevance: SeriesRelevanceData;
  /** Series the student hid ("Besuche ich nicht"), central or Alma. */
  hidden: ReadonlySet<string>;
  /** The student's group per course (`CourseGroups.key` → series id), `NO_GROUP` for none of them. */
  choices: ReadonlyMap<string, string>;
}

/** The key the group picker and the student's choices use for a course. */
const courseKey = (series: CourseSeries) => `${series.semester}|${series.moduleCode ?? ""}|${series.kind}`;

const windowKey = (w: RegistrationWindow) => `${w.from}|${w.fromMinute}|${w.until}|${w.untilMinute}`;

export function courseRegistrationEvents(input: CourseRegistrationInput, today: IsoDate): StudyEvent[] {
  const now = semesterOfDate(today);
  const semesters = new Set([now, nextSemester(now)]);
  const inAlma = new Set(input.alma.series.map(courseKey));
  const hiddenInAlma = new Set(input.alma.series.filter((series) => input.hidden.has(series.id)).map(courseKey));
  // A course is one title of a module and kind in a semester; its parallel groups are its series, with windows or without.
  const courses = new Map<string, CourseSeries[]>();
  for (const series of input.central.series) {
    if (series.moduleCode === undefined || !semesters.has(series.semester) || input.hidden.has(series.id)) continue;
    const id = `${courseKey(series)}|${titleKey(series.title)}`;
    courses.set(id, [...(courses.get(id) ?? []), series]);
  }

  const events: StudyEvent[] = [];
  const ids = new Set<string>();
  for (const [id, groups] of courses) {
    const first = groups[0] as CourseSeries;
    const key = courseKey(first);
    const choice = input.choices.get(key);
    if (choice === NO_GROUP || hiddenInAlma.has(key)) continue;
    if (!inAlma.has(key) && !groups.some((series) => takesCourse(series, input.relevance, now))) continue;
    const carriers = new Map<string, { window: RegistrationWindow; groups: CourseSeries[] }>();
    for (const series of groups)
      for (const window of series.enrollment?.windows ?? []) {
        const known = carriers.get(windowKey(window));
        if (known) known.groups.push(series);
        else carriers.set(windowKey(window), { window, groups: [series] });
      }
    const chosen = groups.some((series) => series.id === choice) ? choice : undefined;
    for (const { window, groups: carrying } of carriers.values()) {
      if (carrying.length === groups.length) {
        events.push(eventOf(id, first, window, ids));
        continue;
      }
      for (const series of carrying)
        if (chosen === undefined || series.id === chosen) events.push(eventOf(id, series, window, ids, series.group));
    }
  }
  return events;
}

function eventOf(
  courseId: string,
  series: CourseSeries,
  window: RegistrationWindow,
  ids: Set<string>,
  group?: string,
): StudyEvent {
  // Stable while Alma moves the window's end, so a ticked or hidden window stays so; two windows opening together keep theirs.
  const base = `central:enrollment/${shortHash([courseId, group ?? "", window.from, window.fromMinute].join("|"))}`;
  const id = ids.has(base) ? `${base}-${shortHash(windowKey(window))}` : base;
  ids.add(id);
  // A window from midnight opens with its day; its end keeps the minute Alma states ("23:59").
  const fromMinute = window.fromMinute > 0 ? { fromMinute: window.fromMinute } : {};
  return {
    id,
    source: "central",
    title: series.title,
    category: "deadline",
    start: window.from,
    ...(window.fromMinute > 0 ? { startMinute: window.fromMinute } : {}),
    ...(window.until > window.from ? { end: window.until } : {}),
    endMinute: window.untilMinute,
    place: "Alma",
    ...(series.moduleCode !== undefined ? { moduleCode: series.moduleCode } : {}),
    optional: false,
    estimated: false,
    resit: false,
    interimTest: false,
    registration: {
      kind: "course",
      from: window.from,
      ...fromMinute,
      until: window.until,
      untilMinute: window.untilMinute,
    },
    course: { semester: series.semester, kind: series.kind, ...(group !== undefined ? { group } : {}) },
    enrollsIn: { semester: series.semester, title: series.title },
    ...(series.enrollment ? { sourceUrl: series.enrollment.url } : {}),
    cancelled: false,
  };
}
