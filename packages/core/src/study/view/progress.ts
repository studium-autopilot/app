/**
 * Study progress (Studienverlauf): the student's semesters with their modules and ECTS, what the model plan still leaves open in
 * them, the milestones of the regulations and a forecast, with the semesters of the journey up to it. Exams, days off and the
 * week of the semester are left to the views that show them (Prüfungen, Termine, Heute).
 */
import type { ModuleCode } from "../../moduleCode";
import { addDays, daysBetween, daysInMonth, isoFromParts, type IsoDate } from "../../time/isoDate";
import { catalogModule, chosenTrack } from "../catalog/lookup";
import type { StudyData } from "../data";
import { isDone, stateOf, type ModuleStatus } from "../plan/status";
import { thesisRulesOf } from "../regulations/partRules";
import { studyRulesOf } from "../regulations/registry";
import type { Sourced, StudyWhen } from "../regulations/types";
import { ectsSummary, type EctsSummary } from "../rules/ects";
import { assignment, inPlan, placement, trackRules } from "../rules/track";
import { semesterDates, type SemesterDates } from "../semester/calendar";
import { compareSemesters, type SemesterName } from "../semester/semesterName";
import { nthStudySemester, studySemesterNumber, studyTimeline, type StudySemester, type StudyTimeline } from "../semester/studySemesters";
import { openEcts, planEntries, spreadParts, type OpenEcts } from "./modelPlan";

export interface ProgressModule {
  code: ModuleCode;
  status: ModuleStatus;
  /** The module's ECTS, or its share in this semester where the model plan spreads it (SQ100: 3 here, 6 in the next). */
  ects: number;
  part: boolean;
  inPlan: boolean;
  additional: boolean;
}

export interface ProgressSemester {
  /** A semester the student planned a module in outside the study time has no study-semester number. */
  entry: StudySemester;
  when: "past" | "current" | "future";
  modules: readonly ProgressModule[];
  /** ECTS of the planned modules placed here. */
  plannedEcts: number;
  /** ECTS passed or recognised here (additional modules excluded). */
  earnedEcts: number;
  /** ECTS the model plan puts here for a block that no module placed here covers yet. */
  open: readonly OpenEcts[];
  /** Listed modules (compulsory or to choose in some track) not in the plan, recommended for this study semester: options. */
  choosable: readonly ModuleCode[];
}

/**
 * `abroadApplication` and `thesisAllocation` are steps the regulations time in months of a study semester (the Erasmus
 * application in November of the 3rd, thesis preferences in June/July of the 4th); `allExams` is the end of the last study
 * semester the regulations allow.
 */
export type MilestoneKind = "chooseTrack" | "orientation" | "abroadApplication" | "studyAbroad" | "thesisAllocation" | "thesis" | "degree" | "allExams";

export interface Milestone {
  kind: MilestoneKind;
  date: IsoDate;
  studySemester: number | null;
  /** Null where the app can't know: a recommendation (study abroad) or a step outside the app (an application). */
  done: boolean | null;
  /** Behind today: a deadline's day, a span's last month. */
  past: boolean;
  /**
   * Where a done step was reached, as far as the app can tell: the Orientierungsprüfung at the end of the semester of its last
   * module, else its own date; never after today. Absent while it isn't done.
   */
  reached?: IsoDate;
  estimated: boolean;
  /** The months it falls in ("Juni/Juli"); `date` is the first day of the first. */
  months?: readonly number[];
  /** Where the regulations set it; absent where only the catalog does (the Orientierungsprüfung, the degree). */
  rule?: Sourced;
  /** A degree made of parts: the part whose step it is (an index into `composition.parts`), each with its own Orientierungsprüfung. */
  part?: number;
}

/** Why the study takes longer: the pace so far, a module the student planned later, a failed module's retake, or the time already past the end. */
export type ForecastCause = "pace" | "plan" | "retake" | "overtime";

/** The forecast's last semester and its end; `estimated` where the calendar only estimates its dates. */
interface ForecastEnd {
  lastSemester: SemesterName;
  end: IsoDate;
  estimated: boolean;
}

/**
 * `regular`: nothing to go by yet (no semester finished, no ECTS), so the regular study time. `onTrack`: it fits the regular
 * study time. `behind`: it takes `semestersNeeded` study semesters; `ectsPerSemester` is the pace so far, null without one.
 */
export type Forecast =
  | ({ kind: "regular" } & ForecastEnd)
  | ({ kind: "onTrack" } & ForecastEnd)
  | ({ kind: "behind"; ectsPerSemester: number | null; semestersNeeded: number; cause: ForecastCause } & ForecastEnd);

/** A semester of the journey; `extra` lies past the regular study time, there because the forecast needs it. */
export interface JourneyStation {
  entry: StudySemester;
  extra: boolean;
}

/** The journey shows at most this many semesters past the regular study time; the forecast still says the full number. */
const MAX_EXTRA = 4;

export interface StudyProgress {
  timeline: StudyTimeline;
  semesters: readonly ProgressSemester[];
  afterEnd: boolean;
  ects: EctsSummary;
  milestones: readonly Milestone[];
  /**
   * Day n of the regular study time (counting up), its length and the days left; the semesters of the journey: the study time,
   * longer where the forecast needs it.
   */
  journey: { day: number; totalDays: number; daysLeft: number; plannedEcts: number; forecast: Forecast; stations: readonly JourneyStation[] };
}

/** A span's last day ("Juni/Juli" → 31 July), a deadline's own day. */
function lastDay(date: IsoDate, months: readonly number[] | undefined): IsoDate {
  const first = months?.[0];
  const last = months?.[months.length - 1];
  if (first === undefined || last === undefined) return date;
  const year = Number(date.slice(0, 4)) + (last < first ? 1 : 0);
  return isoFromParts(year, last, daysInMonth(year, last));
}

/**
 * When a step of the rules falls in its semester: its start without months, else the first day of the first month (or its
 * `day`) inside the semester; none where the semester doesn't hold the month (a WS holds October to March of two years).
 */
function dateIn(semester: { start: IsoDate; end: IsoDate }, when: StudyWhen): IsoDate | undefined {
  const month = when.months?.[0];
  if (month === undefined) return semester.start;
  const years = [Number(semester.start.slice(0, 4)), Number(semester.end.slice(0, 4))];
  return years.map((year) => isoFromParts(year, month, when.day ?? 1)).find((date) => date >= semester.start && date <= semester.end);
}

/**
 * The milestones of the catalog and the programme's rules: track choice, Orientierungsprüfung, the application for a semester
 * abroad and the semester itself (a recommendation), thesis preferences and thesis, degree, and the last study semester for all
 * exams. The thesis may lie in a semester of the journey past the study time; the degree stays at the end of the regular study
 * time. A step timed in months the semester doesn't hold (November of a summer semester) has no date and stays out.
 */
function milestones(data: StudyData, timeline: StudyTimeline, stations: readonly JourneyStation[], ects: EctsSummary, today: IsoDate): Milestone[] {
  const { catalog, profile } = data;
  const rules = trackRules(catalog, profile.track);
  const bySemester = (n: number) => timeline.semesters.find((s) => s.studySemester === n);
  const result: Milestone[] = [];
  const regulations = studyRulesOf(catalog.id);
  const add = (
    kind: MilestoneKind,
    entry: StudySemester | undefined,
    date: IsoDate | undefined,
    done: boolean | null,
    { estimated = false, rule, months, part }: { estimated?: boolean; rule?: Sourced | null; months?: readonly number[]; part?: number } = {},
  ) => {
    if (!entry || !date) return;
    const sourced = rule && rule.sources.length > 0 ? { rule: { sources: rule.sources, ...(rule.unconfirmed ? { unconfirmed: true as const } : {}) } } : {};
    const reach = done ? { reached: date < today ? date : today } : {};
    const own = part === undefined ? {} : { part };
    result.push({ kind, date, studySemester: entry.studySemester, done, past: lastDay(date, months) < today, ...reach, estimated, ...(months ? { months } : {}), ...sourced, ...own });
  };
  const byRule = (kind: MilestoneKind, when: (Sourced & StudyWhen) | null | undefined, done: boolean | null) => {
    const entry = when ? bySemester(when.studySemester) : undefined;
    // Months show as a span ("im Juni/Juli"); a day is a deadline, said as its date.
    const months = when?.months && when.day === undefined ? { months: when.months } : {};
    if (when && entry) add(kind, entry, dateIn(entry.semester, when), done, { rule: when, ...months });
  };
  // A single-track programme has nothing to choose; a track kept from another programme counts as not chosen. The rules' date
  // where they give one (IE's Double Degree: 31 January), else the catalog's semester.
  if (catalog.tracks.length > 1) {
    const chosen = chosenTrack(catalog, profile.track) !== null;
    const when = regulations?.trackChoice ?? (catalog.trackChoiceStudySemester !== undefined ? { studySemester: catalog.trackChoiceStudySemester, sources: [] } : null);
    byRule("chooseTrack", when, chosen);
  }
  if (rules.parts && ects.parts) {
    // Each part's own, by its own deadline: one part's done never reads as the other's.
    rules.parts.forEach((part, index) => {
      const status = ects.parts?.[index]?.orientation;
      const entry = part.orientation && bySemester(part.orientation.deadlineStudySemester);
      if (status && entry) add("orientation", entry, entry.semester.end, status.met, { part: index });
    });
  } else if (rules.orientation && ects.orientation) {
    const entry = bySemester(rules.orientation.deadlineStudySemester);
    add("orientation", entry, entry?.semester.end, ects.orientation.met);
  }
  byRule("abroadApplication", regulations?.abroadApplication, null);
  for (const milestone of rules.milestones ?? []) {
    const entry = bySemester(milestone.studySemester);
    add(milestone.kind, entry, entry && addDays(entry.semester.start, Math.floor(daysBetween(entry.semester.start, entry.semester.end) / 2)), null);
  }
  if (rules.thesis) {
    const state = stateOf(data.modules, rules.thesis);
    const passed = state ? isDone(state.status) : false;
    // The part's that holds the thesis in a degree made of parts, as the rules card says (a Lehramt subject's BT on its thesis).
    byRule("thesisAllocation", thesisRulesOf(catalog, profile.track)?.allocation, passed ? true : null);
    const entry = stations.find((s) => s.entry.semester.name === state?.plannedSemester)?.entry ?? bySemester(rules.regularStudySemesters);
    // Its date is the plan's, not a rule's: the admission stays with the rules.
    add("thesis", entry, entry?.semester.lectureStart, passed, entry ? { estimated: entry.semester.estimated } : undefined);
  }
  const last = timeline.semesters[timeline.semesters.length - 1];
  const reached = ects.complete;
  add("degree", last, last?.semester.end, reached);
  // Past the timeline (FS 9 of a six-semester Bachelor): its own entry, which the journey shows only where it runs that far.
  // Where the ordinance sets no last study semester, there is no such station.
  const lastSemester = rules.maxStudySemesters;
  if (lastSemester !== null) {
    const final = stations.find((s) => s.entry.studySemester === lastSemester)?.entry ?? {
      semester: nthStudySemester(profile, data.calendar, today, lastSemester),
      studySemester: lastSemester,
      leave: false,
    };
    add("allExams", final, ects.finalDeadline ?? undefined, reached, {
      estimated: final.semester.estimated,
      ...(regulations?.allExamsBy !== undefined ? { rule: regulations.allExamsBy } : {}),
    });
  }
  return result.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

interface PlacedModule extends ProgressModule {
  block: string | null;
  /** The model plan names the module itself, so it doesn't fill a block entry. */
  named: boolean;
}

const sum = (values: readonly number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 10) / 10;

/**
 * How many study semesters the study takes: the pace so far (ECTS per finished semester), the latest semester the student
 * planned a module they still need in, a failed module's retake (in its planned semester if that is still ahead, else the one
 * after today's) and, before all ECTS are in, today's study semester. More than the regular study semesters is `behind`, its
 * cause the largest of these (the student's own plan first).
 */
function forecast(data: StudyData, timeline: StudyTimeline, ects: EctsSummary, today: IsoDate, regular: number): Forecast {
  const { catalog, profile } = data;
  const number = (name: SemesterName) => studySemesterNumber(profile, today, name) ?? 0;
  const finished = timeline.semesters.filter((s) => !s.leave && s.semester.end < today).length;
  const pace = ects.earned > 0 && finished > 0 ? ects.earned / finished : null;
  const now = number(timeline.current.semester.name);
  let plan = 0;
  let retake = 0;
  for (const module of catalog.modules) {
    const state = stateOf(data.modules, module.code);
    if (!inPlan(catalog, module, state, profile.track) || (state && isDone(state.status))) continue;
    const place = placement(catalog, timeline, module, state, profile.track);
    const at = place ? number(place.semester) : 0;
    if (state?.status === "failed") retake = Math.max(retake, at > now ? at : now + 1);
    else plan = Math.max(plan, at);
  }
  const done = ects.complete;
  const needs: [ForecastCause, number][] = [
    ["plan", plan],
    ["retake", retake],
    // Done is done, whatever the pace; a pace that divides the total exactly needs no extra semester for rounding noise.
    ["pace", done || pace === null ? 0 : Math.ceil(ects.total / pace - 1e-9)],
    ["overtime", done ? 0 : now],
  ];
  const [cause, needed] = needs.reduce((best, next) => (next[1] > best[1] ? next : best));
  const ending = (semester: SemesterDates): ForecastEnd => ({ lastSemester: semester.name, end: semester.end, estimated: semester.estimated });
  if (needed <= regular) {
    const end = ending(nthStudySemester(profile, data.calendar, today, regular));
    return pace === null ? { kind: "regular", ...end } : { kind: "onTrack", ...end };
  }
  return {
    kind: "behind",
    ectsPerSemester: pace === null ? null : Math.round(pace),
    semestersNeeded: needed,
    cause,
    ...ending(nthStudySemester(profile, data.calendar, today, needed)),
  };
}

/** The journey's semesters: the timeline, run on to the forecast's last semester (at most `MAX_EXTRA` past the regular ones). */
function journeyStations(data: StudyData, today: IsoDate, regular: number, prognosis: Forecast): JourneyStation[] {
  const length = prognosis.kind === "behind" ? Math.min(prognosis.semestersNeeded, regular + MAX_EXTRA) : regular;
  let count = 0;
  return studyTimeline(data.profile, data.calendar, today, length).semesters.map((entry) => {
    if (entry.studySemester !== null) count = entry.studySemester;
    return { entry, extra: entry.studySemester === null ? count >= regular : count > regular };
  });
}

/** The end of the semester the last module of the Orientierungsprüfung (of one part, where given) was passed in, at the latest today. */
function orientationReached(semesters: readonly ProgressSemester[], ects: EctsSummary, today: IsoDate, part: number | undefined): IsoDate {
  const status = part === undefined ? ects.orientation : ects.parts?.[part]?.orientation;
  const passed = new Set(status?.passed ?? []);
  const last = semesters.filter((s) => s.modules.some((m) => passed.has(m.code))).pop()?.entry.semester.end ?? today;
  return last < today ? last : today;
}

export function studyProgress(data: StudyData, today: IsoDate): StudyProgress {
  const { catalog, profile } = data;
  const regular = trackRules(catalog, profile.track).regularStudySemesters;
  const timeline = studyTimeline(profile, data.calendar, today, regular);
  const ects = ectsSummary(data, today);
  const prognosis = forecast(data, timeline, ects, today, regular);
  const stations = journeyStations(data, today, regular, prognosis);
  const entries = planEntries(catalog, profile.track);
  const listed = new Set(
    Object.values(catalog.rules).flatMap((rules) => rules.blocks.flatMap(({ pool }) => (pool.kind === "modules" || pool.kind === "choose" ? pool.codes : []))),
  );
  const placed = new Map<SemesterName, PlacedModule[]>();
  const choosable = new Map<number, ModuleCode[]>();
  for (const module of catalog.modules) {
    const state = stateOf(data.modules, module.code);
    const planned = inPlan(catalog, module, state, profile.track);
    const place = placement(catalog, timeline, module, state, profile.track);
    if (!place) {
      if (!planned && listed.has(module.code) && module.countsTowardDegree) {
        choosable.set(module.recommendedSemester, [...(choosable.get(module.recommendedSemester) ?? []), module.code]);
      }
      continue;
    }
    const spread = place.source === "modelPlan" ? spreadParts(entries, module.code) : [];
    const shares = spread.flatMap((part) => {
      const name = timeline.semesters.find((s) => s.studySemester === part.studySemester)?.semester.name;
      return name ? [{ name, ects: part.ects }] : [];
    });
    const parts = shares.length > 1 ? shares : [{ name: place.semester, ects: module.ects }];
    const block = planned ? (assignment(catalog, module, state, profile.track)?.block.id ?? null) : null;
    const named = entries.some((entry) => entry.kind === "module" && entry.code === module.code);
    for (const part of parts) {
      const row: PlacedModule = {
        code: module.code,
        status: state?.status ?? "open",
        ects: part.ects,
        part: parts.length > 1,
        inPlan: planned,
        additional: state?.additional === true,
        block,
        named,
      };
      placed.set(part.name, [...(placed.get(part.name) ?? []), row]);
    }
  }
  // A module planned for a semester outside the study time (an old plan after the study start changed) gets a column of its own.
  const outside = [...placed.keys()]
    .filter((name) => !timeline.semesters.some((s) => s.semester.name === name))
    .map((name): StudySemester => ({ semester: semesterDates(data.calendar, name), studySemester: null, leave: false }));
  const counted = (code: ModuleCode) => {
    const state = stateOf(data.modules, code);
    return state !== undefined && isDone(state.status) && !state.additional && catalogModule(catalog, code)?.countsTowardDegree === true;
  };
  const columns = [...timeline.semesters, ...outside].sort((a, b) => compareSemesters(a.semester.name, b.semester.name));
  // The student's own choices fill the model plan's block entries; modules the plan names don't.
  const open = openEcts(
    entries,
    columns.map(({ semester, studySemester }) => ({
      studySemester,
      chosen: (placed.get(semester.name) ?? []).flatMap((m) => (m.inPlan && !m.named && m.block !== null ? [{ block: m.block, ects: m.ects }] : [])),
    })),
  );
  const semesters = columns.map((entry): ProgressSemester => {
    const { semester, studySemester } = entry;
    const rows = placed.get(semester.name) ?? [];
    return {
      entry,
      when: semester.end < today ? "past" : semester.start <= today ? "current" : "future",
      modules: rows.map(({ block: _block, named: _named, ...module }) => module),
      plannedEcts: sum(rows.filter((m) => m.inPlan).map((m) => m.ects)),
      earnedEcts: sum(rows.filter((m) => counted(m.code)).map((m) => m.ects)),
      open: studySemester === null ? [] : (open.get(studySemester) ?? []),
      choosable: studySemester === null ? [] : (choosable.get(studySemester) ?? []),
    };
  });
  const first = timeline.semesters[0] as StudySemester;
  // The timeline runs on to today; the days count the regular study time.
  const last = timeline.semesters.find((s) => s.studySemester === regular) ?? (timeline.semesters[timeline.semesters.length - 1] as StudySemester);
  const totalDays = daysBetween(first.semester.start, last.semester.end) + 1;
  return {
    timeline,
    semesters,
    afterEnd: today > last.semester.end,
    ects,
    milestones: milestones(data, timeline, stations, ects, today).map((m) => (m.kind === "orientation" && m.done ? { ...m, reached: orientationReached(semesters, ects, today, m.part) } : m)),
    journey: {
      day: Math.max(0, Math.min(totalDays, daysBetween(first.semester.start, today) + 1)),
      totalDays,
      daysLeft: Math.max(0, daysBetween(today, last.semester.end)),
      plannedEcts: semesters.reduce((total, s) => total + s.plannedEcts, 0),
      forecast: prognosis,
      stations,
    },
  };
}
