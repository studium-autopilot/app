/**
 * The exam season at a glance (Prüfungen): the next two exam periods that aren't over, the exams in each with its own or the
 * period's registration window, the modules of this semester still without an exam date, exams and interim tests outside the periods,
 * and the exam registration windows up to the end of the season. Exam periods come from the calendar only (central data).
 * An exam still ahead of a module the student passed or had recognised is no exam for this student, as in `examOf`, nor is any
 * exam of a module done in an earlier semester, also once its day has passed (`notStudentsExam`).
 */
import { planExamId } from "../../central/adaptV1/events";
import type { ModuleCode } from "../../moduleCode";
import { addDays, type IsoDate } from "../../time/isoDate";
import type { StudyData } from "../data";
import { allExams, examSemester, examsInChosenSitting, notStudentsExam, type Exam } from "../exams/exams";
import { closingDay, phaseOf, type Registration } from "../exams/registrations";
import { visibleEvents } from "../exams/relevance";
import { isDone, stateOf } from "../plan/status";
import { mayHaveExamDate } from "../regulations/examDates";
import { inPlan, placement, trackRules } from "../rules/track";
import type { ExamPeriod, ExamSitting } from "../semester/calendar";
import { semesterOfDate } from "../semester/semesterName";
import { studyTimeline } from "../semester/studySemesters";
import { attemptsExhausted, resitDue } from "./resitDue";

export interface OverviewPeriod {
  period: ExamPeriod;
  /** Exams and interim tests in the chosen sitting of their module. */
  exams: readonly Exam[];
  /** The same modules' exams in the other sitting (the Nachholtermin of an exam the student writes in the Haupttermin). */
  otherSitting: readonly Exam[];
  /** The period's own registration window ("Prüfungsanmeldung Haupttermin WS 2026/27"); null when no source has one. */
  registration: Registration | null;
  /** A Nachholtermin's modules without an exam in it yet: failed in the Haupttermin, or the student chose it (`resitDue`). */
  due: readonly ModuleCode[];
}

export interface ExamOverview {
  periods: readonly OverviewPeriod[];
  /**
   * Planned modules of the current semester (or registered or running) with no exam in a shown period, none ahead and none this
   * semester already written, not done and not due in a shown Nachholtermin.
   */
  undated: readonly ModuleCode[];
  /** Those of `undated` whose exam will get a date (`mayHaveExamDate`). */
  dateToFollow: readonly ModuleCode[];
  /** The others of `undated`: examined without an exam date (Hausarbeit, portfolio), or not at all. */
  withoutDate: readonly ModuleCode[];
  /** No module of the catalog is planned for the current semester, nor registered or running, done ones counted too. */
  nonePlanned: boolean;
  /** Exams and interim tests of this time that fall outside the shown periods (Prüfungen: "Demnächst"). */
  outsidePeriods: readonly Exam[];
  /** Exam registration windows from the first of this month to the end of the last shown period, by opening day; one per span of days. */
  windows: readonly Registration[];
  /**
   * The window an exam is registered in, by event id: its own (the plan's for this exam, else its module's), else its period's,
   * or outside the periods its sitting's when that closes before it. Interim tests have none.
   */
  registrationOf: Readonly<Record<string, Registration>>;
}

const PERIODS = 2;
/** A registration window closes at most this long before the exams it is for (central windows close 1–3 weeks before). */
const WINDOW_LEAD_DAYS = 90;
/** Without exam periods the timeline's windows reach this far ahead. */
const WINDOW_HORIZON_DAYS = 120;

export function examOverview(data: StudyData, today: IsoDate): ExamOverview {
  const periods = [...data.calendar.examPeriods]
    .filter((period) => period.end >= today)
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
    .slice(0, PERIODS);
  const exams = examsInChosenSitting(data, today).filter((exam) => !notStudentsExam(exam, data, today));
  const periodOf = (date: IsoDate) => periods.find(({ start, end }) => start <= date && date <= end);
  const timeline = studyTimeline(
    data.profile,
    data.calendar,
    today,
    trackRules(data.catalog, data.profile.track).regularStudySemesters,
  );
  const semester = timeline.current.semester.name;
  const current = new Set<ModuleCode>();
  const expected = new Set<ModuleCode>();
  let nonePlanned = true;
  for (const module of data.catalog.modules) {
    const state = stateOf(data.modules, module.code);
    if (!inPlan(data.catalog, module, state, data.profile.track)) continue;
    const thisSemester =
      placement(data.catalog, timeline, module, state, data.profile.track)?.semester === semester ||
      state?.status === "registered" ||
      state?.status === "running";
    if (!thisSemester) continue;
    nonePlanned = false;
    if ((state && isDone(state.status)) || attemptsExhausted(data.catalog, module.code, state)) continue;
    current.add(module.code);
    if (mayHaveExamDate(module.assessment)) expected.add(module.code);
  }
  const within = (period: ExamPeriod) => (exam: Exam) => period.start <= exam.date && exam.date <= period.end;
  const due = periods.map((period) => resitDue(data, period, exams, exams.filter(within(period)), current, today));
  const dueSomewhere = new Set(due.flat());
  // An exam of this semester already written is the module's exam: its result is open, not its date (bug: S100 on 20.02.). So is
  // one Alma books for the winter and holds in April.
  const written = ({ date, event }: Exam) => event.alma !== undefined && semesterOfDate(date) === semester;
  const undated = [...current].filter(
    (code) =>
      !dueSomewhere.has(code) &&
      !exams.some(
        (exam) =>
          exam.moduleCode === code &&
          !exam.interimTest &&
          (periodOf(exam.date) ||
            exam.date >= today ||
            examSemester(exam, data.calendar) === semester ||
            written(exam)),
      ),
  );
  const horizon = periods[periods.length - 1]?.end;
  const outsidePeriods = exams.filter(
    (exam) => !periodOf(exam.date) && exam.date >= today && (horizon === undefined || exam.date <= horizon),
  );

  const allWindows = examWindows(data, today);
  const monthStart = `${today.slice(0, 8)}01`;
  const windowsUntil = horizon ?? addDays(today, WINDOW_HORIZON_DAYS);
  // One band per window on the timeline: a course's copy of the central window has the same days.
  const windows = allWindows.filter(
    (w, i) =>
      windowEnd(w) >= monthStart &&
      windowStart(w) <= windowsUntil &&
      allWindows.findIndex((o) => o.from === w.from && o.until === w.until) === i,
  );
  const periodWindows = periods.map((period) => sittingWindow(period.sitting, period.start, allWindows));

  // The exams the data holds, hidden ones too: a plan window of one of them is no other exam's.
  const examIds = new Set(data.events.filter((event) => event.category === "exam").map((event) => event.id));
  const registrationOf: Record<string, Registration> = {};
  for (const exam of [...outsidePeriods, ...exams.filter((e) => periodOf(e.date))]) {
    if (exam.interimTest) continue;
    const period = periodOf(exam.date);
    const window =
      ownWindow(exam, allWindows, examIds) ??
      (period ? periodWindows[periods.indexOf(period)] : sittingWindow(exam.sitting, exam.date, allWindows));
    if (window) registrationOf[exam.event.id] = window;
  }

  // The modules this season is about: an exam date ahead or in a shown period, or still waiting for one.
  const mine = new Set<ModuleCode>([...undated, ...dueSomewhere]);
  for (const exam of exams)
    if (exam.moduleCode !== undefined && !exam.interimTest && (periodOf(exam.date) || exam.date >= today))
      mine.add(exam.moduleCode);
  const chosen = new Set(exams.map((exam) => exam.event.id));
  const other = allExams(data, today).filter((exam) => {
    if (
      exam.interimTest ||
      exam.done ||
      exam.moduleCode === undefined ||
      chosen.has(exam.event.id) ||
      !mine.has(exam.moduleCode)
    )
      return false;
    const state = stateOf(data.modules, exam.moduleCode);
    return !(state && isDone(state.status));
  });

  return {
    periods: periods.map((period, i) => ({
      period,
      exams: exams.filter(within(period)),
      otherSitting: other.filter(within(period)),
      registration: periodWindows[i] ?? null,
      due: due[i] ?? [],
    })),
    undated,
    dateToFollow: undated.filter((code) => expected.has(code)),
    withoutDate: undated.filter((code) => !expected.has(code)),
    nonePlanned,
    outsidePeriods,
    windows,
    registrationOf,
  };
}

const windowStart = (w: Registration): IsoDate => w.from ?? w.until ?? w.event.start;
const windowEnd = (w: Registration): IsoDate => w.until ?? w.from ?? w.event.start;

/** Every exam registration window the student sees, by opening day. */
function examWindows(data: StudyData, today: IsoDate): Registration[] {
  const windows: Registration[] = [];
  for (const event of visibleEvents(data, today)) {
    const window = event.registration;
    if (window?.kind !== "exam" || (window.from === undefined && window.until === undefined)) continue;
    const closes = closingDay(event);
    windows.push({
      event,
      ...window,
      ...(closes !== undefined ? { closes } : {}),
      phase: phaseOf(event, today),
      registered: window.registered === true,
      eventIds: [event.id],
    });
  }
  return windows.sort((a, b) => (windowStart(a) < windowStart(b) ? -1 : windowStart(a) > windowStart(b) ? 1 : 0));
}

/**
 * The sitting's general window (no module) that closes before `day`, within the lead; the latest such. `day` is a period's first
 * day, or the day of an exam outside the periods (E323 on 21.01., before the Haupttermin's period): one that closes after that
 * exam was not its window, and the exam gets none.
 */
function sittingWindow(sitting: ExamSitting, day: IsoDate, windows: readonly Registration[]): Registration | null {
  const earliest = addDays(day, -WINDOW_LEAD_DAYS);
  let best: Registration | null = null;
  for (const window of windows) {
    if (window.event.moduleCode !== undefined || window.event.resit !== (sitting === "resit")) continue;
    const end = windowEnd(window);
    if (end >= day || end < earliest) continue;
    if (!best || end > windowEnd(best)) best = window;
  }
  return best;
}

/**
 * The exam's own window. A window of the Prüfungsamt's plan names its exam and is that exam's alone, whatever its days: B321 has
 * Brand Management on 14.12. (own window, closing 09.12.) and International Marketing on 01.02. (the general one), and by module
 * alone the latter got the former's. Else a window of its module (an ILIAS course's "Anmeldung zur Klausur") that names no other
 * exam the data holds, closing before it, of the same sitting: a Haupttermin window is no registration for the Nachholtermin six
 * weeks later.
 */
function ownWindow(exam: Exam, windows: readonly Registration[], examIds: ReadonlySet<string>): Registration | null {
  const linked = windows.find((window) => planExamId(window.event) === exam.event.id);
  if (linked) return linked;
  const earliest = addDays(exam.date, -WINDOW_LEAD_DAYS);
  let best: Registration | null = null;
  for (const window of windows) {
    if (window.event.moduleCode !== exam.moduleCode || window.event.resit !== (exam.sitting === "resit")) continue;
    const other = planExamId(window.event);
    if (other !== undefined && examIds.has(other)) continue;
    const end = windowEnd(window);
    if (end > exam.date || end < earliest) continue;
    if (!best || end > windowEnd(best)) best = window;
  }
  return best;
}
