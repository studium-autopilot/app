/**
 * Invented rows for the study-model tests (not part of the public API). Catalog and semester dates are the real bundled data;
 * events, sessions and module states are made up.
 */
import type { CourseSeries, EventState, Session, StudyEvent } from "../events/types";
import type { BerlinTime, Clock } from "../time/berlin";
import { berlinToUtc } from "../time/berlin";
import type { IsoDate } from "../time/isoDate";
import { bundledCatalog } from "./catalog/registry";
import type { StudyData } from "./data";
import type { ModuleState } from "./plan/status";
import type { StudyProfile } from "./profile";
import type { PointsScale } from "./rules/gradeScale";
import type { ModuleFacts, ProgrammeCatalog } from "./rules/types";
import { publishedCalendar, type ExamPeriod, type SemesterCalendar } from "./semester/calendar";

export const catalog: ProgrammeCatalog = bundledCatalog();

/** The juristische Punkte with the table of AT Nebenfach Rechtswissenschaft 2020 § 18 (5), AmtlBek 2020 Nr. 3 S. 47. */
export const POINTS: PointsScale = {
  kind: "points",
  max: 18,
  passedFrom: 4,
  decimals: 2,
  toGrade: [
    { from: 14, grade: 1.0 },
    { from: 11.5, grade: 1.3 },
    { from: 10.5, grade: 1.7 },
    { from: 9.5, grade: 2.0 },
    { from: 8.5, grade: 2.3 },
    { from: 7.5, grade: 2.7 },
    { from: 6.5, grade: 3.0 },
    { from: 5.5, grade: 3.3 },
    { from: 4.5, grade: 3.7 },
    { from: 4, grade: 4.0 },
    { from: 0, grade: 5.0 },
  ],
};

/** Exam periods of WS 2026/27 and SS 2027 as the central data has them (main published, the rest estimated). */
export const EXAM_PERIODS: readonly ExamPeriod[] = [
  { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false },
  { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true },
  { semester: "SS 2027", sitting: "main", start: "2027-07-16", end: "2027-07-30", estimated: true },
  { semester: "SS 2027", sitting: "resit", start: "2027-09-27", end: "2027-10-08", estimated: true },
];

export const calendar: SemesterCalendar = { ...publishedCalendar(), examPeriods: EXAM_PERIODS };

export function profile(overrides: Partial<StudyProfile> = {}): StudyProfile {
  return { studyStart: "WS 2026/27", track: "economics", leaveSemesters: [], ...overrides };
}

export function state(code: string, overrides: Partial<ModuleState> = {}): ModuleState {
  return { code, status: "open", ...overrides };
}

let nextId = 0;

export function event(overrides: Partial<StudyEvent> & Pick<StudyEvent, "start" | "title">): StudyEvent {
  nextId += 1;
  return {
    id: `central:${nextId}`,
    source: "central",
    category: "event",
    optional: false,
    estimated: false,
    resit: false,
    interimTest: false,
    cancelled: false,
    ...overrides,
  };
}

export function exam(start: IsoDate, moduleCode: string, overrides: Partial<StudyEvent> = {}): StudyEvent {
  return event({ start, title: `Klausur ${moduleCode}`, category: "exam", moduleCode, ...overrides });
}

export function deadline(start: IsoDate, title: string, overrides: Partial<StudyEvent> = {}): StudyEvent {
  return event({ start, title, category: "deadline", ...overrides });
}

export function eventState(eventId: string, overrides: Partial<EventState> = {}): EventState {
  return { eventId, done: false, hidden: false, updatedAt: 0, ...overrides };
}

export function studyData(overrides: Partial<StudyData> = {}): StudyData {
  return {
    catalog,
    calendar,
    profile: profile(),
    modules: [],
    events: [],
    eventStates: [],
    courses: [],
    ...overrides,
  };
}

/** A catalog with extra invented modules, for rules that need chosen ECTS sizes. */
export function catalogWith(...modules: ModuleFacts[]): ProgrammeCatalog {
  return { ...catalog, modules: [...catalog.modules, ...modules] };
}

/** An invented module of the Schwerpunkte: on no list of any track, counting in its areas. */
export function focusModule(
  code: string,
  areas: readonly string[],
  ects: number,
  overrides: Partial<ModuleFacts> = {},
): ModuleFacts {
  return {
    code,
    title: `Beispiel ${code}`,
    titleEn: `Example ${code}`,
    ects,
    areas,
    graded: true,
    recommendedSemester: 4,
    offered: ["winter", "summer"],
    languages: ["en"],
    assessment: "Klausur 60 min",
    countsTowardDegree: true,
    ...overrides,
  };
}

export function series(id: string, overrides: Partial<CourseSeries> = {}): CourseSeries {
  return { id, source: "alma", kind: "lecture", title: `Kurs ${id}`, semester: "WS 2026/27", ...overrides };
}

export function session(
  seriesId: string,
  date: IsoDate,
  start: string,
  end: string,
  overrides: Partial<Session> = {},
): Session {
  const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
  return {
    seriesId,
    date,
    startMinute: minutes(start),
    endMinute: minutes(end),
    online: false,
    status: "normal",
    ...overrides,
  };
}

export function at(date: IsoDate, clock: string): BerlinTime {
  return { date, minute: Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5)) };
}

export function clockAt(date: IsoDate, clock: string): Clock {
  const instant = berlinToUtc(date, at(date, clock).minute);
  return { now: () => instant };
}
