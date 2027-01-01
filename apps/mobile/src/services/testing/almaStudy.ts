/** Test support, imported only by tests: an invented B.Sc. Geographie student and what Alma's page "Belegungen" lists for them. */
import {
  bundledCatalog,
  publishedCalendar,
  type EventState,
  type ExamPeriod,
  type ModuleState,
  type ProgrammeCatalog,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { almaLeftOver, seasonTargets } from "../../screens/dates/almaEnrollments";
import { examsModel } from "../../screens/dates/datesModel";
import type { EnrollmentCheck } from "../../state/connections";
import { createStudyView, type StudyInput } from "../studyView";
import { event } from "./planData";

export const WS = "WS 2026/27";
export const TODAY = "2026-11-09";
export const DAY = "2027-02-10";
export const geographie = bundledCatalog("bsc-geographie-po2021");

/** GEO 14 is examined by a Klausur, GEO 41 by a Hausarbeit. */
export const entry = (patch: Partial<AlmaExamEntry> = {}): AlmaExamEntry => ({
  title: "GEO 14 Wissenschaftstheorie",
  moduleCode: null,
  status: "admitted",
  statusText: "zugelassen",
  semester: WS,
  dates: [DAY],
  form: "Klausur",
  ...patch,
});
export const page = (exams: AlmaExamEntry[], patch: Partial<EnrollmentCheck> = {}): EnrollmentCheck => ({
  on: TODAY,
  state: "entries",
  semester: WS,
  exams,
  others: [],
  ...patch,
});
export const running: ModuleState = { code: "GEO 14", status: "running" };
export const exam = (source: "central" | "own" | "ilias", start: string, patch: Partial<StudyEvent> = {}) =>
  event({
    id: `${source}:${start}`,
    source,
    title: "Klausur",
    category: "exam",
    start,
    moduleCode: "GEO 14",
    ...patch,
  });

export interface Student {
  enrollments: EnrollmentCheck | null;
  central?: StudyEvent[];
  own?: StudyEvent[];
  modules?: ModuleState[];
  examPeriods?: ExamPeriod[];
  eventStates?: EventState[];
  catalog?: ProgrammeCatalog;
}

/** The study data every screen, reminder and widget reads, as the snapshot makes it; without exam periods by default. */
export function study({
  enrollments,
  central = [],
  own = [],
  modules = [running],
  examPeriods = [],
  eventStates = [],
  catalog = geographie,
}: Student) {
  const none = { series: [], sessions: [] };
  return createStudyView().study({
    catalog,
    calendar: { ...publishedCalendar(), examPeriods },
    profile: { programme: catalog.id, track: Object.keys(catalog.rules)[0], studyStart: WS, leaveSemesters: [] },
    modules,
    central,
    offers: [],
    interests: { followedGroups: new Set(), hiddenTopics: new Set() },
    ilias: [],
    own,
    enrollments,
    eventStates,
    courses: [],
    memberships: [],
    timetables: { central: none, alma: none },
    hiddenSeries: new Set(),
    iliasGroups: [],
    groupChoices: new Map(),
    today: TODAY,
  } as unknown as StudyInput);
}
export const days = (data: StudyData, today = TODAY) =>
  examsModel(data, today).overview.outsidePeriods.map((e) => `${e.event.source} ${e.date}`);
export const leftOver = (data: StudyData, check: EnrollmentCheck, today = TODAY) => {
  const { overview, past } = examsModel(data, today);
  return almaLeftOver(seasonTargets(overview, past), check, geographie).map((item) => item.title);
};
