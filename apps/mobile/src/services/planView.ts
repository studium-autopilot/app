/**
 * The study-plan part of the snapshot (`snapshot.plan`): a plan for each module of this semester with a chapter list, the
 * student's own or the central one (`planLists`, `plannedModules`, `buildModulePlan`), shaped by the student's plan settings, as
 * rows per chapter for the screens; and what to
 * study today (`fillToday`, after the rows checked today), from the chapter lists, the student's ticks and to-dos; and the
 * semester chart over all plans and over each one (`semesterChart`).
 */
import {
  addDays,
  buildModulePlan,
  catalogModule,
  chooseShare,
  DEFAULT_PLAN_SETTINGS,
  doneOn,
  entriesBetween,
  fillToday,
  minutesOn,
  mondayOf,
  plannedModules,
  planLists,
  semesterDates,
  semesterChart,
  semesterOfDate,
  targetAsGrade,
  todayCandidates,
  type Break,
  type ChapterFlags,
  type ChapterKey,
  type ChapterList,
  type ChartModule,
  type IsoDate,
  type ModuleCode,
  type OwnList,
  type PlanDay,
  type PlanSettings,
  type PlanStatus,
  type SemesterChart,
  type SemesterName,
  type StudyData,
  type Timetable,
  type Todo,
  type TodayModule,
  type TodayPick,
  unitOf,
} from "@studium-autopilot/core";
import type { TickRow } from "../data/userRepo";
import { setupOpen, STALE_DAYS, tickedSince, unplanned, type UnplannedModule } from "./planStanding";

export interface PlanChapter {
  key: ChapterKey;
  number: string;
  title: string;
  /** Understood share: 1 when ticked, else its ticked sub-chapters pro rata. */
  share: number;
  /** The chapter itself is ticked (then every sub-chapter counts as done). */
  ticked: boolean;
  /** Understood before the plan began: no work of it. */
  known: boolean;
  due: IsoDate;
  minutes: number;
  flags: ChapterFlags;
  url: string | null;
  lectureDate: IsoDate | null;
  interimTestDate: IsoDate | null;
  /** `done`: understood, also through a chapter ticked as a whole; `ticked`: its own stored tick, which an assistant reads. */
  parts: readonly { key: ChapterKey; number: string; title: string; done: boolean; ticked: boolean }[];
}

export interface PlanWeek {
  monday: IsoDate;
  /** "Zeit in dieser Woche": the share of a normal week the student set, 1 = full. */
  factor: number;
  /** Indices of the chapters due on this week's Sunday. */
  chapters: readonly number[];
}

export interface PlanModule {
  moduleCode: ModuleCode;
  semester: SemesterName;
  status: PlanStatus;
  /** Share of the module's weight understood. */
  understood: number;
  /** "Alles verstanden" by this day. */
  target: IsoDate;
  exam: IsoDate;
  /** The exam date is estimated (or only the exam period or lecture end is known). */
  examEstimated: boolean;
  /** Where the chapter list comes from ("Folien 00, S. 3"), and whether it is partly estimated. */
  source: string;
  provisional: boolean;
  /** Counted past exams; "Zeit je Kapitel" needs at least `PAST_EXAMS_FOR_TIME`. */
  pastExams: number | null;
  timeByPastExams: boolean;
  weeks: readonly PlanWeek[];
  currentWeek: number;
  chapters: readonly PlanChapter[];
  /** This module alone on the semester chart. */
  chart: SemesterChart | null;
  /** The student's own list applies (`ownList.ts`); `since`: its plan start (null: with the lectures). */
  own: boolean;
  since: IsoDate | null;
  /** The central data has a list for the module and semester. */
  central: boolean;
  /** An own list is stored while the central one applies ("Zurück zu meiner Liste"). */
  ownStored: boolean;
  /** A central list came after the own one: the switch is offered once ("Wechseln" · "Bei meiner bleiben"). */
  askSwitch: boolean;
}

export interface PlanSnapshot {
  modules: readonly PlanModule[];
  /** Every module's plan on one semester chart. */
  chart: SemesterChart | null;
  /** "Heute": open rows filling today's minutes, after the rows checked today. */
  today: readonly TodayPick[];
  /** Rows checked today, as they were. */
  done: readonly TodayPick[];
  /** Today's study minutes, and those of the rows checked today. */
  minutes: number;
  spent: number;
  settings: PlanSettings;
  /**
   * "Wo stehst du?" is still open for this semester (`setupOpen`): the plan knows nothing of the student, so the Lernplan asks
   * before it shows anything, and no chapter is on today's list. A chapter an assistant ticked doesn't close it.
   */
  setup: SemesterName | null;
  /** Chapters are overdue and nobody ticked one for `STALE_DAYS`: the plan no longer knows where the student stands. */
  stale: boolean;
  /** This semester's modules with an exam ahead and no chapter list: what the setup proposes chapters for, and "Ohne Lernplan". */
  without: readonly UnplannedModule[];
  /** The central lists and the student's own, of every semester: what "Kapitel bearbeiten" and "Liste aus SS … übernehmen" start from. */
  lists: { central: readonly ChapterList[]; own: readonly OwnList[] };
}

/** Fewer counted past exams say nothing about which chapters exams ask for (the plugin's rule). */
export const PAST_EXAMS_FOR_TIME = 5;

export const EMPTY_PLAN: PlanSnapshot = {
  modules: [],
  chart: null,
  today: [],
  done: [],
  minutes: 0,
  spent: 0,
  settings: DEFAULT_PLAN_SETTINGS,
  setup: null,
  stale: false,
  without: [],
  lists: { central: [], own: [] },
};

/**
 * The plan's weeks, and past them those in which a chapter that waits for its lecture falls due: the lecture can hold it back beyond
 * the day everything should be understood, and in no week it would be missing from the page.
 */
function weeksShown(planned: readonly { monday: IsoDate }[], chapters: readonly { due: IsoDate }[]): IsoDate[] {
  const mondays = planned.map((week) => week.monday);
  const last = chapters.reduce((latest, { due }) => (due > latest ? due : latest), "");
  for (let next = addDays(mondays.at(-1)!, 7); next <= last; next = addDays(next, 7)) mondays.push(next);
  return mondays;
}

export function buildPlans(
  study: StudyData,
  timetable: Timetable,
  central: readonly ChapterList[],
  own: readonly OwnList[],
  ticks: readonly TickRow[],
  todos: readonly Todo[],
  stored: PlanSettings | null,
  day: PlanDay | null,
  today: IsoDate,
): PlanSnapshot {
  const settings = stored ?? DEFAULT_PLAN_SETTINGS;
  const share = chooseShare(
    settings.sharePercent,
    targetAsGrade(study.catalog.grades, study.profile.targetGrade),
  ).share;
  const ticked = new Set<ChapterKey>(ticks.filter((t) => t.done).map((t) => t.key));
  const modules: PlanModule[] = [];
  const charted: ChartModule[] = [];
  const breaks: Break[] = [];
  const forToday: TodayModule[] = [];
  const lists = planLists(central, own);
  const semester = semesterOfDate(today);
  const setup = setupOpen(settings, lists, ticks, semester);
  // Only an answer with its time says what was known before the plan began.
  const start = settings.start?.semester === semester ? settings.start : null;
  const answered = start?.at;
  const known =
    answered === undefined
      ? undefined
      : new Set<ChapterKey>(
          ticks.filter((t) => t.done && (t.effectiveAt <= answered || start?.known?.includes(t.key))).map((t) => t.key),
        );
  for (const { list, exam, examEstimated } of plannedModules(study, lists, today, timetable)) {
    const same = (l: { moduleCode: ModuleCode; semester: SemesterName }) =>
      l.moduleCode === list.moduleCode && l.semester === list.semester;
    const stored = own.find(same);
    const hasCentral = central.some(same);
    const dates = semesterDates(study.calendar, list.semester);
    const timeByPastExams = settings.timeByPastExams.includes(list.moduleCode);
    const semesterBreaks = dates.breaks.map((b) => ({ from: b.start, to: b.end }));
    for (const b of semesterBreaks) if (!breaks.some((x) => x.from === b.from && x.to === b.to)) breaks.push(b);
    const plan = buildModulePlan({
      list,
      done: ticked,
      lectureStart: dates.lectureStart,
      lectureEnd: dates.lectureEnd,
      // An own list plans from its week ("Wo stehst du?" is for the central lists).
      since: list.own ? (list.since ?? null) : (start?.from ?? null),
      ...(known ? { known } : {}),
      exam,
      share,
      preLearn: settings.preLearn,
      timePerChapter: timeByPastExams,
      breaks: semesterBreaks,
      daysOff: dates.daysOff.map((d) => d.date),
      factors: settings.weekFactors,
      today,
    });
    const chapters = list.chapters.map((c, i): PlanChapter => ({
      key: c.key,
      number: c.number,
      title: c.title,
      share: plan.shares[i] ?? 0,
      ticked: ticked.has(c.key),
      known: plan.known[i] ?? false,
      due: plan.due[i] ?? exam,
      minutes: plan.minutes[i] ?? 45,
      flags: plan.flags[i]!,
      url: c.url,
      lectureDate: c.lectureDate,
      interimTestDate: c.interimTestDate,
      parts: c.parts.map((p) => ({
        key: p.key,
        number: p.number,
        title: p.title,
        done: ticked.has(c.key) || ticked.has(p.key),
        ticked: ticked.has(p.key),
      })),
    }));
    const chartModule: ChartModule = {
      moduleCode: list.moduleCode,
      // Where modules carry no ECTS, each weighs the same.
      ects: unitOf(study.catalog) === "ects" ? (catalogModule(study.catalog, list.moduleCode)?.ects ?? null) : null,
      plan: plan.plan,
      chapters: list.chapters.map((_, i) => ({
        weight: plan.weights[i] ?? 1,
        minutes: plan.minutes[i] ?? 45,
        share: plan.shares[i] ?? 0,
        late: (plan.available[i] ?? false) && (plan.reached[i] ?? false),
        known: plan.known[i] ?? false,
      })),
      target: plan.target,
      exam,
      interimTests: list.chapters.flatMap((c) => (c.interimTestDate ? [c.interimTestDate] : [])),
      behind: plan.status.kind === "behind" || (plan.status.kind === "preparation" && plan.status.count > 0),
    };
    charted.push(chartModule);
    const mondays = weeksShown(plan.plan.weeks, chapters);
    modules.push({
      moduleCode: list.moduleCode,
      semester: list.semester,
      status: plan.status,
      understood: plan.plan.total > 0 ? plan.plan.done / plan.plan.total : 0,
      target: plan.target,
      exam,
      examEstimated,
      source: list.source,
      provisional: list.provisional,
      pastExams: list.pastExams,
      timeByPastExams,
      weeks: mondays.map((monday) => ({
        monday,
        factor: settings.weekFactors[monday] ?? 1,
        chapters: chapters.flatMap((c, i) => (c.due === addDays(monday, 6) ? [i] : [])),
      })),
      currentWeek: today < mondays[0]! ? -1 : mondays.filter((monday) => monday < mondayOf(today)).length,
      chapters,
      chart: semesterChart([chartModule], semesterBreaks, today),
      own: list.own === true,
      since: list.own ? (list.since ?? null) : null,
      central: hasCentral,
      ownStored: stored !== undefined && !stored.active,
      askSwitch: stored !== undefined && stored.active && !stored.kept && hasCentral,
    });
    const classSoon = entriesBetween(timetable, today, addDays(today, 1)).some(
      (e) => e.series.moduleCode === list.moduleCode && e.session.status !== "cancelled",
    );
    forToday.push({
      moduleCode: list.moduleCode,
      chapters: list.chapters.map((c, i) => ({
        key: c.key,
        weight: plan.weights[i] ?? 1,
        share: plan.shares[i] ?? 0,
        available: plan.available[i] ?? false,
        reached: plan.reached[i] ?? false,
        minutes: plan.minutes[i] ?? 45,
        parts: c.parts.map((p) => ({ key: p.key, done: ticked.has(p.key) })),
      })),
      plan: plan.plan,
      preLearn: settings.preLearn,
      classSoon,
    });
  }
  const minutes = minutesOn(settings, day, today);
  const done = doneOn(day, today);
  return {
    modules,
    chart: semesterChart(charted, breaks, today),
    // Before the student said where they stand, every chapter would be here as overdue: a guess, not a plan.
    today: fillToday(todayCandidates(setup ? [] : forToday, todos, today), minutes, done),
    done,
    minutes,
    spent: done.reduce((sum, pick) => sum + pick.minutes, 0),
    settings,
    setup,
    stale:
      modules.some((m) => m.status.kind === "behind") && !tickedSince(ticks, answered, addDays(today, -STALE_DAYS)),
    without: unplanned(study, timetable, modules, semester, today),
    lists: { central, own },
  };
}
