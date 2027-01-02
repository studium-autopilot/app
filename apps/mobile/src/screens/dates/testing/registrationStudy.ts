/** An invented student in the exam registration of WS 2026/27, for the tests of what Heute, Termine and Prüfungen say about it. */
import {
  bundledCatalog,
  publishedCalendar,
  type ModuleState,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { withAlmaExams } from "../../../services/almaExams";
import type { EnrollmentCheck } from "../../../state/connections";

const event = (patch: Partial<StudyEvent> & Pick<StudyEvent, "id" | "title" | "start">): StudyEvent => ({
  source: "central",
  category: "deadline",
  optional: false,
  estimated: false,
  resit: false,
  interimTest: false,
  cancelled: false,
  ...patch,
});

export const examWindow = (id: string, from: string, until: string | undefined, patch: Partial<StudyEvent> = {}) =>
  event({
    id: `central:${id}`,
    title: "Prüfungsanmeldung Haupttermin WS 2026/27",
    start: from,
    ...(until ? { end: until } : {}),
    place: "Alma",
    registration: { kind: "exam", from, ...(until ? { until } : {}) },
    ...patch,
  });

export const examOn = (code: string, start: string, patch: Partial<StudyEvent> = {}) =>
  event({
    id: `central:${code.toLowerCase()}`,
    title: `Klausur ${code}`,
    category: "exam",
    start,
    moduleCode: code,
    ...patch,
  });

/** The general window, 07.12. to 18.01. */
export const GENERAL = examWindow("general", "2026-12-07", "2027-01-18");
/** Opens a day after 14.01. and ends four weeks after the exam registration. */
export const REENROLMENT = event({
  id: "central:rueckmeldung",
  title: "Rückmeldung für das SS 2027",
  start: "2027-01-15",
  end: "2027-02-15",
});

export function registrationStudy(
  modules: readonly ModuleState[],
  events: readonly StudyEvent[],
  patch: Partial<StudyData> = {},
): StudyData {
  return {
    catalog: bundledCatalog(),
    profile: { track: "open", studyStart: "WS 2025/26", leaveSemesters: [] },
    calendar: {
      ...publishedCalendar(),
      examPeriods: [
        { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false },
      ],
    },
    modules,
    events,
    eventStates: [],
    courses: [],
    ...patch,
  } as unknown as StudyData;
}

/** The study once Alma's page is read, as `studyView` joins it. */
export const withPage = (study: StudyData, page: EnrollmentCheck | null): StudyData => ({
  ...study,
  events: withAlmaExams(study.events, page, study.catalog, study.calendar),
});

export const running = (code: string): ModuleState => ({ code, status: "running" });
export const registered = (code: string): ModuleState => ({ code, status: "registered" });
