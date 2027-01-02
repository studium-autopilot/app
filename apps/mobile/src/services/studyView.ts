/**
 * The study part of the snapshot: the semester calendar (bundled, plus the central exam periods), everything the study rules
 * read (`StudyData`), and the merged timetable. Central dates, talks and ILIAS dates pass the student's interests (`isFollowed`:
 * ILIAS's quiet dates carry the topic `ilias`) and central series `isRelevantSeries` here, so every screen, reminder and widget
 * sees the same; Alma series are the student's own and always stay. Alma's enrollment windows of the student's courses come as
 * `courseWindows` (`courseRegistrationEvents`), whatever the interests: they are the student's courses, and only registrations.
 * The Alma series go along as `almaSeries`, so a central date of a module outside the catalog reaches a student who takes it.
 * A central date for one weekday's parallel groups (`fuer`) stays only for the student's own group (`forMyGroups`), by the same
 * courses and groups the timetable keeps (`groups`), so the week and the dates never disagree about which group is theirs.
 * A Staatsexamen's state-exam dates come from the app's own data (`stateExamEvents`). The exams the student is registered for in
 * Alma join them last, where no other source has them (`withAlmaExams`).
 */
import {
  courseGroups,
  courseRegistrationEvents,
  forMyGroups,
  myGroupDays,
  type CourseGroups,
  type CourseMembership,
  type CourseSeries,
  isFollowed,
  isRelevantSeries,
  mergeTimetables,
  semesterOfDate,
  stateExamEvents,
  withMyGroups,
  studyTimeline,
  trackRules,
  type EventState,
  type ExamPeriod,
  type IliasGroupText,
  type Interests,
  type IsoDate,
  type ModuleState,
  type MyGroupDays,
  type OwnCourse,
  type ProgrammeCatalog,
  type SemesterCalendar,
  type StudyData,
  type StudyEvent,
  type StudyProfile,
  type Timetable,
} from "@studium-autopilot/core";
import type { EnrollmentCheck } from "../state/connections";
import { withAlmaExams } from "./almaExams";
import { memo } from "./memo";

export interface StudyInput {
  catalog: ProgrammeCatalog;
  calendar: SemesterCalendar;
  profile: StudyProfile;
  modules: readonly ModuleState[];
  central: readonly StudyEvent[];
  /** The talks of `angebote.json`: like central dates, they come only for followed groups. */
  offers: readonly StudyEvent[];
  interests: Interests;
  ilias: readonly StudyEvent[];
  own: readonly StudyEvent[];
  /** Alma's page "Belegungen", as this device read it last. */
  enrollments: EnrollmentCheck | null;
  eventStates: readonly EventState[];
  courses: readonly OwnCourse[];
  /** ILIAS courses and groups with a module, for "Dieses Semester". */
  memberships: readonly CourseMembership[];
  /** The central and Alma timetables as stored, for the courses' enrollment windows. */
  timetables: { central: Timetable; alma: Timetable };
  hiddenSeries: ReadonlySet<string>;
  /** The student's ILIAS groups: which of a course's parallel groups is theirs (`courseGroups`). */
  iliasGroups: readonly IliasGroupText[];
  /** The student's group per course (`CourseGroups.key`), `NO_GROUP` for "none of these". */
  groupChoices: ReadonlyMap<string, string>;
  today: IsoDate;
}

/** The merged timetable and the courses with parallel groups behind it, for the group picker. */
export interface TimetableView {
  timetable: Timetable;
  courses: readonly CourseGroups[];
}

export interface StudyView {
  calendar(published: SemesterCalendar, examPeriods: readonly ExamPeriod[]): SemesterCalendar;
  study(input: StudyInput): StudyData;
  timetable(
    study: StudyData,
    central: Timetable,
    alma: Timetable,
    hidden: ReadonlySet<string>,
    today: IsoDate,
    ilias: readonly IliasGroupText[],
    choices: ReadonlyMap<string, string>,
  ): TimetableView;
}

export function createStudyView(): StudyView {
  const calendar = memo((published: SemesterCalendar, examPeriods: readonly ExamPeriod[]): SemesterCalendar =>
    examPeriods.length ? { ...published, examPeriods } : published,
  );

  const enrollments = memo(
    (
      central: Timetable,
      alma: Timetable,
      catalog: ProgrammeCatalog,
      calendar: SemesterCalendar,
      profile: StudyProfile,
      modules: readonly ModuleState[],
      hidden: ReadonlySet<string>,
      choices: ReadonlyMap<string, string>,
      today: IsoDate,
    ): readonly StudyEvent[] => {
      const timeline = studyTimeline(
        profile,
        calendar,
        today,
        trackRules(catalog, profile.track).regularStudySemesters,
      );
      return courseRegistrationEvents(
        { central, alma, relevance: { catalog, profile, modules, timeline }, hidden, choices },
        today,
      );
    },
  );

  // The central series the student may take and the courses with parallel groups among them, with the student's group in each:
  // the timetable keeps their group's series, the dates their group's date (`forMyGroups`).
  const groups = memo(
    (
      central: Timetable,
      alma: Timetable,
      catalog: ProgrammeCatalog,
      calendar: SemesterCalendar,
      profile: StudyProfile,
      modules: readonly ModuleState[],
      ilias: readonly IliasGroupText[],
      choices: ReadonlyMap<string, string>,
      today: IsoDate,
    ): { mine: Timetable; courses: readonly CourseGroups[] } => {
      const timeline = studyTimeline(
        profile,
        calendar,
        today,
        trackRules(catalog, profile.track).regularStudySemesters,
      );
      const relevance = { catalog, profile, modules, timeline };
      const relevant = new Set(
        central.series.filter((series) => isRelevantSeries(series, relevance, today)).map((series) => series.id),
      );
      const mine = {
        series: central.series.filter((s) => relevant.has(s.id)),
        sessions: central.sessions.filter((s) => relevant.has(s.seriesId)),
      };
      return { mine, courses: courseGroups(mine, alma, ilias, choices, semesterOfDate(today)) };
    },
  );
  const groupDays = memo((courses: readonly CourseGroups[], alma: Timetable): MyGroupDays =>
    myGroupDays(courses, alma),
  );

  const followed = memo(
    (
      central: readonly StudyEvent[],
      offers: readonly StudyEvent[],
      interests: Interests,
      ilias: readonly StudyEvent[],
    ): readonly StudyEvent[] => [...central, ...offers, ...ilias].filter((event) => isFollowed(event, interests)),
  );
  const events = memo(
    (
      dates: readonly StudyEvent[],
      own: readonly StudyEvent[],
      days: MyGroupDays,
      state: readonly StudyEvent[],
    ): readonly StudyEvent[] => [...forMyGroups(dates, days), ...state, ...own],
  );
  // A Staatsexamen's own dates: the student's, whatever groups they follow.
  const stateDates = memo(
    (
      catalog: ProgrammeCatalog,
      calendar: SemesterCalendar,
      profile: StudyProfile,
      modules: readonly ModuleState[],
      today: IsoDate,
    ): readonly StudyEvent[] => stateExamEvents({ catalog, calendar, profile, modules }, today),
  );
  const withAlma = memo(withAlmaExams);
  // Every weekday's date of a sheet, also those `forMyGroups` left out: a tick switched off clears them too (`StudyData.groupDates`).
  const groupDates = memo((dates: readonly StudyEvent[]): readonly StudyEvent[] =>
    dates.filter((event) => event.forGroups !== undefined),
  );

  const study = memo(
    (
      catalog: ProgrammeCatalog,
      calendar: SemesterCalendar,
      profile: StudyProfile,
      modules: readonly ModuleState[],
      all: readonly StudyEvent[],
      eventStates: readonly EventState[],
      courses: readonly OwnCourse[],
      memberships: readonly CourseMembership[],
      courseWindows: readonly StudyEvent[],
      sheets: readonly StudyEvent[],
      almaSeries: readonly CourseSeries[],
    ): StudyData => ({
      catalog,
      calendar,
      profile,
      modules,
      events: all,
      eventStates,
      courses,
      memberships,
      courseWindows,
      groupDates: sheets,
      almaSeries,
    }),
  );

  const timetable = memo(
    (
      data: StudyData,
      central: Timetable,
      alma: Timetable,
      hidden: ReadonlySet<string>,
      today: IsoDate,
      ilias: readonly IliasGroupText[],
      choices: ReadonlyMap<string, string>,
    ): TimetableView => {
      const { mine, courses } = groups(
        central,
        alma,
        data.catalog,
        data.calendar,
        data.profile,
        data.modules,
        ilias,
        choices,
        today,
      );
      const merged = mergeTimetables({ alma, central: withMyGroups(mine, courses), centralAll: central });
      return { timetable: { ...merged, hiddenSeries: hidden }, courses };
    },
  );

  return {
    calendar,
    study: (input) => {
      const { central, alma } = input.timetables;
      const windows = enrollments(
        central,
        alma,
        input.catalog,
        input.calendar,
        input.profile,
        input.modules,
        input.hiddenSeries,
        input.groupChoices,
        input.today,
      );
      const { courses } = groups(
        central,
        alma,
        input.catalog,
        input.calendar,
        input.profile,
        input.modules,
        input.iliasGroups,
        input.groupChoices,
        input.today,
      );
      const dates = followed(input.central, input.offers, input.interests, input.ilias);
      const all = withAlma(
        events(
          dates,
          input.own,
          groupDays(courses, alma),
          stateDates(input.catalog, input.calendar, input.profile, input.modules, input.today),
        ),
        input.enrollments,
        input.catalog,
        input.calendar,
      );
      return study(
        input.catalog,
        input.calendar,
        input.profile,
        input.modules,
        all,
        input.eventStates,
        input.courses,
        input.memberships,
        windows,
        groupDates(dates),
        alma.series,
      );
    },
    timetable,
  };
}
