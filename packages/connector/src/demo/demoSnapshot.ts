/**
 * The demo student's agent snapshot, built the way the app builds one after its first demo refresh: the central data through its
 * readers, the demo university through the real clients and feed readers, the student's own data from `demoUserData`, the
 * merged timetable and its changes by the app's rules, then `agentSnapshot`. Dev mode serves it, and so will the App Review
 * code. Everything hangs on the clock, so "this week" is always the demo's week.
 *
 * Study plan, flashcards and documents are left out (`omitted`): the app builds them from its own state (`buildPlans`, the
 * learning view, the document sync), which only the device has, and invented ones contradicted what the demo app shows.
 */
import {
  addDays,
  agentSnapshot,
  berlinToday,
  catalogOf,
  courseGroups,
  courseRegistrationEvents,
  departmentsOf,
  examPeriodsFor,
  followedGroups,
  groupDepartmentsOf,
  iliasDateEvents,
  iliasDeadlineEvents,
  inCentralDepartment,
  isFollowed,
  isRelevantSeries,
  mergeTimetables,
  publishedCalendar,
  readCentralFile,
  semesterOfDate,
  studyTimeline,
  teachingDays,
  timetableChanges,
  timetableSessions,
  trackRules,
  withMyGroups,
  type AgentSnapshot,
  type AgentSnapshotInput,
  type CentralData,
  type Clock,
  type EventTopic,
  type StudyData,
} from "@studium-autopilot/core";
import { demoUserData } from "@studium-autopilot/demo";
import { readDemoUniversity } from "./demoUniversity";

/** The central files the demo needs, as parsed JSON (the demo snapshot of `packages/demo/data/central-v1`). */
export type DemoCentralFiles = Readonly<
  Record<"termine.json" | "veranstaltungen.json" | "semester.json" | "angebote.json" | "quellen.json", unknown>
>;

/** The feeds reach this far: past the end of the next semester. */
const FEED_DAYS = 240;

export async function demoAgentSnapshot(clock: Clock, central: DemoCentralFiles): Promise<AgentSnapshot> {
  return agentSnapshot(await demoAppState(clock, central), clock);
}

/** What the demo app holds after its first refresh, without the parts only the device builds. */
export async function demoAppState(clock: Clock, central: DemoCentralFiles): Promise<AgentSnapshotInput> {
  const today = berlinToday(clock);
  const user = demoUserData(clock);
  const isTeachingDay = teachingDays(publishedCalendar());
  const read = <K extends keyof DemoCentralFiles>(name: K): CentralData[K] => {
    const result = readCentralFile(name, central[name], isTeachingDay);
    if (!result.ok) throw new Error(`Demo central data: ${name} rejected`);
    return result.data;
  };
  const centralTimetable = read("veranstaltungen.json");
  const profile = user.profile;
  const catalog = catalogOf(profile);
  // Only the student's department(s)' exam periods and dates apply automatically, as in the app (`services/snapshot.ts`).
  const departments = departmentsOf(catalog);
  const inDepartment = inCentralDepartment(catalog);
  const examPeriods = examPeriodsFor(read("semester.json"), departments);
  const calendar = examPeriods.length ? { ...publishedCalendar(), examPeriods } : publishedCalendar();
  const sourceGroups = read("quellen.json");
  const university = await readDemoUniversity(clock, addDays(today, FEED_DAYS), catalog);

  const timeline = studyTimeline(profile, calendar, today, trackRules(catalog, profile.track).regularStudySemesters);
  const relevance = { catalog, profile, modules: user.moduleStates, timeline };
  const relevant = new Set(
    centralTimetable.series.filter((series) => isRelevantSeries(series, relevance, today)).map((series) => series.id),
  );
  const mine = {
    series: centralTimetable.series.filter((s) => relevant.has(s.id)),
    sessions: centralTimetable.sessions.filter((s) => relevant.has(s.seriesId)),
  };
  const choices = new Map(user.groupChoices.map((choice) => [choice.course, choice.seriesId]));
  const groups = university.memberships.groups.map((group) => ({
    title: group.title,
    description: group.description,
    moduleCode: group.moduleCode,
    semester: null,
  }));
  const courses = courseGroups(mine, university.alma, groups, choices, semesterOfDate(today));
  const timetable = {
    ...mergeTimetables({ alma: university.alma, central: withMyGroups(mine, courses) }),
    hiddenSeries: new Set<string>(),
  };

  const moduleCodeOf = (ref: string) => university.modules.get(ref) ?? null;
  const { deadlines, windows, entries } = university.calendar;
  const ilias = [
    ...iliasDeadlineEvents(deadlines, { moduleCodeOf, catalog }),
    ...iliasDateEvents(windows, entries, {
      moduleCodeOf,
      isTimetabled: timetableSessions([university.alma, centralTimetable]),
    }),
  ];
  const interests = {
    followedGroups: followedGroups(new Map(), departments, sourceGroups),
    hiddenTopics: new Set<EventTopic>(),
    inDepartment,
    departments,
    groupDepartments: groupDepartmentsOf(sourceGroups),
  };
  const followed = [...read("termine.json"), ...read("angebote.json"), ...ilias].filter((event) =>
    isFollowed(event, interests),
  );
  const study: StudyData = {
    catalog,
    calendar,
    profile,
    modules: user.moduleStates,
    events: [...followed, ...user.events],
    eventStates: user.eventStates,
    courses: user.courses,
    courseWindows: courseRegistrationEvents(
      { central: centralTimetable, alma: university.alma, relevance, hidden: new Set(), choices },
      today,
    ),
  };
  const diff = timetableChanges(university.almaBefore, university.alma, { today, now: clock.now() });

  return {
    study,
    timetable,
    changes: diff.kind === "compared" ? diff.changes : [],
    todos: user.todos,
    status: { lastRefreshAt: clock.now(), problem: null, uniLogin: "verified" },
  };
}
