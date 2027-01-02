/** Study milestones and statutory deadline dates for the study timeline. */
/**
 * Study progress (Studienverlauf): the student's semesters with their modules and ECTS, what the model plan still leaves open in
 * them, the milestones of the regulations and a forecast, with the semesters of the journey up to it. Exams, days off and the
 * week of the semester are left to the views that show them (Prüfungen, Termine, Heute).
 */

import { addDays, daysBetween, daysInMonth, isoFromParts, type IsoDate } from "../../time/isoDate";
import { chosenTrack } from "../catalog/lookup";
import type { StudyData } from "../data";
import { isDone, stateOf } from "../plan/status";
import { thesisRulesOf } from "../regulations/partRules";
import { studyRulesOf } from "../regulations/registry";
import type { Sourced, StudyWhen } from "../regulations/types";
import type { EctsSummary, OrientationStatus } from "../rules/ects";
import type { StateExamStatus } from "../rules/stateExams";
import { trackRules } from "../rules/track";

import { nthStudySemester, type StudySemester, type StudyTimeline } from "../semester/studySemesters";

import type { JourneyStation, Milestone, MilestoneKind } from "./progress";

function lastDay(date: IsoDate, months: readonly number[] | undefined): IsoDate {
  const first = months?.[0];
  const last = months?.[months.length - 1];
  if (first === undefined || last === undefined) return date;
  const year = Number(date.slice(0, 4)) + (last < first ? 1 : 0);
  return isoFromParts(year, last, daysInMonth(year, last));
}

/** The exam with a deadline a milestone stands for: the Orientierungsprüfung (of its part, where given) or a later one. */
export function milestoneDeadline(
  ects: EctsSummary,
  { kind, part, index }: Pick<Milestone, "kind" | "part" | "index">,
): OrientationStatus | null | undefined {
  if (kind === "furtherDeadline") return ects.furtherDeadlines?.[index ?? 0];
  if (kind !== "orientation") return undefined;
  return part === undefined ? ects.orientation : ects.parts?.[part]?.orientation;
}

/**
 * When a step of the rules falls in its semester: its start without months, else the first day of the first month (or its
 * `day`) inside the semester; none where the semester doesn't hold the month (a WS holds October to March of two years).
 */
function dateIn(semester: { start: IsoDate; end: IsoDate }, when: StudyWhen): IsoDate | undefined {
  const month = when.months?.[0];
  if (month === undefined) return semester.start;
  const years = [Number(semester.start.slice(0, 4)), Number(semester.end.slice(0, 4))];
  return years
    .map((year) => isoFromParts(year, month, when.day ?? 1))
    .find((date) => date >= semester.start && date <= semester.end);
}

/**
 * The milestones of the catalog and the programme's rules: track choice, Orientierungsprüfung, later exams due, each state exam's
 * application and last semester, the application for a semester abroad and the semester itself (a recommendation), thesis preferences and thesis, degree, and the last study semester for all
 * exams. The thesis may lie in a semester of the journey past the study time; the degree stays at the end of the regular study
 * time. A step timed in months the semester doesn't hold (November of a summer semester) has no date and stays out.
 */
export function milestones(
  data: StudyData,
  timeline: StudyTimeline,
  stations: readonly JourneyStation[],
  ects: EctsSummary,
  exams: readonly StateExamStatus[],
  today: IsoDate,
): Milestone[] {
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
    {
      estimated = false,
      rule,
      months,
      part,
      index,
    }: { estimated?: boolean; rule?: Sourced | null; months?: readonly number[]; part?: number; index?: number } = {},
  ) => {
    if (!entry || !date) return;
    const sourced =
      rule && rule.sources.length > 0
        ? { rule: { sources: rule.sources, ...(rule.unconfirmed ? { unconfirmed: true as const } : {}) } }
        : {};
    const reach = done ? { reached: date < today ? date : today } : {};
    const own = { ...(part === undefined ? {} : { part }), ...(index === undefined ? {} : { index }) };
    result.push({
      kind,
      date,
      studySemester: entry.studySemester,
      done,
      past: lastDay(date, months) < today,
      ...reach,
      estimated,
      ...(months ? { months } : {}),
      ...sourced,
      ...own,
    });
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
    const when =
      regulations?.trackChoice ??
      (catalog.trackChoiceStudySemester !== undefined
        ? { studySemester: catalog.trackChoiceStudySemester, sources: [] }
        : null);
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
    // By its day: a failed part that has to be repeated soon brings it forward.
    const { deadline } = ects.orientation;
    const entry = timeline.semesters.find(({ semester, leave }) => !leave && semester.end === deadline);
    add("orientation", entry, entry?.semester.end, ects.orientation.met);
  }
  rules.furtherDeadlines?.forEach((rule, index) => {
    const entry = bySemester(rule.deadlineStudySemester);
    const met = ects.furtherDeadlines?.[index]?.met ?? false;
    // Whoever learns a language during the study has longer, which the app can't know: over, never missed.
    const unknown = !met && rule.languageSemesters !== undefined && entry !== undefined && entry.semester.end < today;
    add("furtherDeadline", entry, entry?.semester.end, unknown ? null : met, { index });
  });
  exams.forEach(({ applyBy, latest }, index) => {
    const applying = timeline.semesters.find(
      ({ semester }) => applyBy !== undefined && semester.start <= applyBy && applyBy <= semester.end,
    );
    add("stateExamApplication", applying, applyBy, null, { index });
    const last = rules.stateExams?.[index]?.latest;
    if (last && latest) add("stateExamLatest", stationAt(last.studySemester), latest.date, latest.met, { index });
  });
  byRule("abroadApplication", regulations?.abroadApplication, null);
  for (const milestone of rules.milestones ?? []) {
    const entry = bySemester(milestone.studySemester);
    add(
      milestone.kind,
      entry,
      entry && addDays(entry.semester.start, Math.floor(daysBetween(entry.semester.start, entry.semester.end) / 2)),
      null,
    );
  }
  if (rules.thesis) {
    const state = stateOf(data.modules, rules.thesis);
    const passed = state ? isDone(state.status) : false;
    // The part's that holds the thesis in a degree made of parts, as the rules card says (a Lehramt subject's BT on its thesis).
    byRule("thesisAllocation", thesisRulesOf(catalog, profile.track)?.allocation, passed ? true : null);
    const entry =
      stations.find((s) => s.entry.semester.name === state?.plannedSemester)?.entry ??
      bySemester(rules.regularStudySemesters);
    // Its date is the plan's, not a rule's: the admission stays with the rules.
    add(
      "thesis",
      entry,
      entry?.semester.lectureStart,
      passed,
      entry ? { estimated: entry.semester.estimated } : undefined,
    );
  }
  const last = timeline.semesters[timeline.semesters.length - 1];
  const reached = ects.complete;
  add("degree", last, last?.semester.end, reached);
  // Past the timeline (FS 9 of a six-semester Bachelor): its own entry, which the journey shows only where it runs that far.
  // Where the ordinance sets no last study semester, there is no such station.
  const lastSemester = rules.maxStudySemesters;
  if (lastSemester !== null) {
    const final = stationAt(lastSemester);
    add("allExams", final, ects.finalDeadline ?? undefined, reached, {
      estimated: final.semester.estimated,
      ...(regulations?.allExamsBy !== undefined ? { rule: regulations.allExamsBy } : {}),
    });
  }
  return result.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  function stationAt(n: number): StudySemester {
    return (
      stations.find((s) => s.entry.studySemester === n)?.entry ?? {
        semester: nthStudySemester(profile, data.calendar, today, n),
        studySemester: n,
        leave: false,
      }
    );
  }
}
