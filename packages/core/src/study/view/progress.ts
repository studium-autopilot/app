/**
 * Study progress (Studienverlauf): the student's semesters with their modules and ECTS, what the model plan still leaves open in
 * them, the milestones of the regulations and a forecast, with the semesters of the journey up to it. Exams, days off and the
 * week of the semester are left to the views that show them (Prüfungen, Termine, Heute).
 */
import type { ModuleCode } from "../../moduleCode";
import { daysBetween, type IsoDate } from "../../time/isoDate";
import { catalogModule } from "../catalog/lookup";
import type { StudyData } from "../data";
import { isDone, stateOf, type ModuleStatus } from "../plan/status";

import type { Sourced } from "../regulations/types";
import { ectsSummary, type EctsSummary } from "../rules/ects";
import { assignment, inPlan, isTaken, placement, trackRules } from "../rules/track";
import type { BlockId } from "../rules/types";
import { semesterDates, type SemesterDates } from "../semester/calendar";
import { compareSemesters, type SemesterName } from "../semester/semesterName";
import {
  nthStudySemester,
  studySemesterNumber,
  studyTimeline,
  type StudySemester,
  type StudyTimeline,
} from "../semester/studySemesters";
import { openEcts, planEntries, spreadParts, type OpenEcts } from "./modelPlan";

import { milestones } from "./milestones";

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
export type MilestoneKind =
  | "chooseTrack"
  | "orientation"
  | "abroadApplication"
  | "studyAbroad"
  | "thesisAllocation"
  | "thesis"
  | "degree"
  | "allExams";

export interface Milestone {
  kind: MilestoneKind;
  date: IsoDate;
  studySemester: number | null;
  /** Null where the app can't know: a recommendation (study abroad) or a step outside the app (an application). */
  done: boolean | null;
  /** Behind today: a deadline's day, a span's last month, the end of the thesis's semester. */
  past: boolean;
  /**
   * A step that isn't done and is past: `missed` where an entry says so (a module of it failed), else `unentered`, since then the
   * app knows only that no result is entered. Absent while the thesis is under way.
   */
  late?: "missed" | "unentered";
  /**
   * Where a done step was reached, as far as the app can tell: the Orientierungsprüfung at the end of the semester that
   * first met its rule, else its own date; never after today. Absent while it isn't done.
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
  journey: {
    day: number;
    totalDays: number;
    daysLeft: number;
    plannedEcts: number;
    forecast: Forecast;
    stations: readonly JourneyStation[];
  };
}

/** A span's last day ("Juni/Juli" → 31 July), a deadline's own day. */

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
function forecast(
  data: StudyData,
  timeline: StudyTimeline,
  ects: EctsSummary,
  today: IsoDate,
  regular: number,
): Forecast {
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
    // A stored module no block takes (the second subject ruled it out) is none the student still needs.
    if (!isTaken(catalog, module, state, profile.track)) continue;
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
  const ending = (semester: SemesterDates): ForecastEnd => ({
    lastSemester: semester.name,
    end: semester.end,
    estimated: semester.estimated,
  });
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

/**
 * The end of the first semester whose modules, with those before, meet the Orientierungsprüfung (of one part, where given), at the
 * latest today: another of its modules passed later moves nothing. A module spread over semesters is passed in its last one.
 */
function orientationReached(
  data: StudyData,
  semesters: readonly ProgressSemester[],
  ects: EctsSummary,
  today: IsoDate,
  part: number | undefined,
): IsoDate {
  const of = (summary: EctsSummary) => (part === undefined ? summary.orientation : summary.parts?.[part]?.orientation);
  const passed = of(ects)?.passed ?? [];
  const has = (s: ProgressSemester) => s.modules.some((m) => passed.includes(m.code));
  const met = semesters.filter(has).find((semester) => {
    const later = new Set(
      semesters.slice(semesters.indexOf(semester) + 1).flatMap((s) => s.modules.map((m) => m.code)),
    );
    const modules = data.modules.filter((state) => !passed.includes(state.code) || !later.has(state.code));
    return of(ectsSummary({ ...data, modules }, today))?.met;
  });
  const end = met?.entry.semester.end ?? today;
  return end < today ? end : today;
}

export function studyProgress(data: StudyData, today: IsoDate): StudyProgress {
  const { catalog, profile } = data;
  const regular = trackRules(catalog, profile.track).regularStudySemesters;
  const timeline = studyTimeline(profile, data.calendar, today, regular);
  const ects = ectsSummary(data, today);
  const prognosis = forecast(data, timeline, ects, today, regular);
  const stations = journeyStations(data, today, regular, prognosis);
  const entries = planEntries(catalog, profile.track);
  // Spread parts and named modules follow the full model plan (the undecided track's while open), not only shared semesters.
  const fullEntries = trackRules(catalog, profile.track).modelPlan;
  const listed = new Set(
    Object.values(catalog.rules).flatMap((rules) =>
      rules.blocks.flatMap(({ pool }) => (pool.kind === "modules" || pool.kind === "choose" ? pool.codes : [])),
    ),
  );
  const placed = new Map<SemesterName, PlacedModule[]>();
  const choosable = new Map<number, ModuleCode[]>();
  // Taken in a semester nobody knows, as the plan names none for the student's start (`planForStart`): no open ECTS all the same.
  const unplaced: { block: BlockId; ects: number }[] = [];
  for (const module of catalog.modules) {
    const state = stateOf(data.modules, module.code);
    const planned = inPlan(catalog, module, state, profile.track);
    const place = placement(catalog, timeline, module, state, profile.track);
    if (!place) {
      const taken = module.everySecondYear && state && state.status !== "open";
      const block = taken ? assignment(catalog, module, state, profile.track)?.block.id : undefined;
      if (block !== undefined) unplaced.push({ block, ects: module.ects });
      if (!planned && listed.has(module.code) && module.countsTowardDegree) {
        choosable.set(module.recommendedSemester, [...(choosable.get(module.recommendedSemester) ?? []), module.code]);
      }
      continue;
    }
    const spread = place.source === "modelPlan" ? spreadParts(fullEntries, module.code) : [];
    const shares = spread.flatMap((part) => {
      const name = timeline.semesters.find((s) => s.studySemester === part.studySemester)?.semester.name;
      return name ? [{ name, ects: part.ects }] : [];
    });
    const parts = shares.length > 1 ? shares : [{ name: place.semester, ects: module.ects }];
    const block = planned ? (assignment(catalog, module, state, profile.track)?.block.id ?? null) : null;
    const named = fullEntries.some((entry) => entry.kind === "module" && entry.code === module.code);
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
    .map((name): StudySemester => ({
      semester: semesterDates(data.calendar, name),
      studySemester: null,
      leave: false,
    }));
  const counted = (code: ModuleCode) => {
    const state = stateOf(data.modules, code);
    return (
      state !== undefined &&
      isDone(state.status) &&
      !state.additional &&
      catalogModule(catalog, code)?.countsTowardDegree === true
    );
  };
  const columns = [...timeline.semesters, ...outside].sort((a, b) =>
    compareSemesters(a.semester.name, b.semester.name),
  );
  // The student's own choices (modules and passed own courses) fill the model plan's block entries; modules the plan names don't.
  const courseChoices = [
    ...ects.courses.filter((c) => c.counted > 0).map((c) => ({ block: c.block, ects: c.counted })),
    ...unplaced,
  ];
  const open = openEcts(entries, [
    ...columns.map(({ semester, studySemester }) => ({
      studySemester,
      chosen: (placed.get(semester.name) ?? []).flatMap((m) =>
        m.inPlan && !m.named && m.block !== null ? [{ block: m.block, ects: m.ects }] : [],
      ),
    })),
    ...(courseChoices.length > 0 ? [{ studySemester: null, chosen: courseChoices }] : []),
  ]);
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
  const last =
    timeline.semesters.find((s) => s.studySemester === regular) ??
    (timeline.semesters[timeline.semesters.length - 1] as StudySemester);
  const totalDays = daysBetween(first.semester.start, last.semester.end) + 1;
  return {
    timeline,
    semesters,
    afterEnd: today > last.semester.end,
    ects,
    milestones: milestones(data, timeline, stations, ects, today).map((m) =>
      m.kind === "orientation" && m.done
        ? { ...m, reached: orientationReached(data, semesters, ects, today, m.part) }
        : m,
    ),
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
