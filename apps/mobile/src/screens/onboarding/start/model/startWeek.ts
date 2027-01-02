import {
  courseGroups,
  isRelevantSeries,
  mergeTimetables,
  moduleColours,
  semesterOfDate,
  studyTimeline,
  trackRules,
  withMyGroups,
  type IsoDate,
  type ProgrammeCatalog,
  type SemesterCalendar,
  type Session,
  type StudyProfile,
  type Timetable,
} from "@studium-autopilot/core";

export interface WeekSource {
  /** The published lectures of all programmes. */
  published: Timetable;
  catalog: ProgrammeCatalog;
  calendar: SemesterCalendar;
  today: IsoDate;
}

const NOTHING: Timetable = { series: [], sessions: [] };

/** A lecture as it is planned every week. That one is off or elsewhere this time is news for Heute, not for the first look at a semester. */
const planned = ({ usual, cancelledBy, unofficial: _, ...session }: Session): Session | null =>
  session.status === "extra" || cancelledBy === "break" ? null : { ...session, ...usual, status: "normal" };

/** The same weeks as they are planned: what is off or elsewhere this time turns over from this. */
export const asPlanned = (timetable: Timetable): Timetable => ({
  ...timetable,
  sessions: timetable.sessions.flatMap((session) => planned(session) ?? []),
});

/**
 * The published sessions a student with this profile would have, as `studyView` works them out for the stored one. The first start
 * shows a semester the moment it is touched, so it can't wait until the answer is stored and read back.
 */
export function startWeek({ published, catalog, calendar, today }: WeekSource, profile: StudyProfile): Timetable {
  const timeline = studyTimeline(profile, calendar, today, trackRules(catalog, profile.track).regularStudySemesters);
  const relevance = { catalog, profile, modules: [], timeline };
  const series = published.series.filter((one) => isRelevantSeries(one, relevance, today));
  const ids = new Set(series.map((one) => one.id));
  const mine = { series, sessions: published.sessions.filter((session) => ids.has(session.seriesId)) };
  const courses = courseGroups(mine, NOTHING, [], new Map(), semesterOfDate(today));
  const merged = mergeTimetables({ central: withMyGroups(mine, courses), centralAll: published });
  return {
    series: merged.series,
    sessions: merged.sessions.flatMap((session) => planned(session) ?? []),
    hiddenSeries: new Set(),
  };
}

export interface OpenWeek {
  timetable: Timetable;
  /** The series only some of the Varianten have: they stand there as a possibility. */
  maybe: ReadonlySet<string>;
  /**
   * Heute numbers the colours through a student's own modules, so each Variante has others. These are the first one's that has the
   * module: for whoever takes that one, no course changes its colour with the answer.
   */
  colours: ReadonlyMap<string, number>;
}

/** While the Variante is open: what every one of them has this week, and what depends on it. */
export function openWeek(source: WeekSource, profile: StudyProfile): OpenWeek {
  const weeks = source.catalog.tracks.map((track) => startWeek(source, { ...profile, track: track.id }));
  if (weeks.length === 0) weeks.push(startWeek(source, profile));
  const seen = new Map<string, number>();
  for (const week of weeks) for (const one of week.series) seen.set(one.id, (seen.get(one.id) ?? 0) + 1);
  const series = new Map(weeks.flatMap((week) => week.series.map((one) => [one.id, one] as const)));
  const sessions = new Map(
    weeks.flatMap((week) =>
      week.sessions.map((one) => [JSON.stringify([one.seriesId, one.date, one.startMinute]), one] as const),
    ),
  );
  const colours = new Map<string, number>();
  for (const week of weeks)
    for (const [code, colour] of moduleColours(week, semesterOfDate(source.today)))
      if (!colours.has(code)) colours.set(code, colour);
  return {
    timetable: { series: [...series.values()], sessions: [...sessions.values()], hiddenSeries: new Set() },
    colours,
    maybe: new Set([...seen].filter(([, count]) => count < weeks.length).map(([id]) => id)),
  };
}
