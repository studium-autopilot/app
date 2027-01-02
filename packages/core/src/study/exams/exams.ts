/**
 * Exams from event rows, event state and module state, by one rule for every screen (the plugin's dashboard, study progress and
 * widget each had their own, and disagreed). An exam is a single-day event of category `exam`; a multi-day one is an exam
 * period and lives in the calendar. Per module only the exams of the chosen sitting count: the Haupttermin, or the Nachholtermin
 * when the student chose it or failed. Interim tests are never "the next exam".
 */
import type { StudyEvent } from "../../events/types";
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import type { ExamSitting, SemesterCalendar } from "../semester/calendar";
import { compareSemesters, type SemesterName } from "../semester/semesterName";
import { isDone, stateOf, type ModuleState, type ModuleStatus } from "../plan/status";
import { compareByTime, eventStateOf, examDateSemester, visibleEvents, type EventData } from "./relevance";

export interface Exam {
  event: StudyEvent;
  moduleCode?: ModuleCode;
  date: IsoDate;
  startMinute?: number;
  sitting: ExamSitting;
  interimTest: boolean;
  estimated: boolean;
  /** From the cohort's chat, confirmed by no official source (`StudyEvent.unofficial`). */
  unofficial?: true;
  /** Ticked by the student, or (for a real exam) the module is passed or recognised. */
  done: boolean;
  /** Still to come and not done. */
  open: boolean;
  moduleStatus?: ModuleStatus;
}

/** When the same exam comes from several sources, the maintained central row wins over the student's copy and ILIAS. */
const PRECEDENCE: Readonly<Record<StudyEvent["source"], number>> = { central: 0, own: 1, ilias: 2, alma: 3 };

/** An exam event as an exam, on its first day: one `allExams` merged away or a multi-day one too can be judged on its own. */
export function examFrom(event: StudyEvent, data: EventData, today: IsoDate): Exam {
  const state = event.moduleCode === undefined ? undefined : stateOf(data.modules, event.moduleCode);
  const ticked = eventStateOf(data.eventStates, event.id)?.done === true;
  const done = ticked || (!event.interimTest && state !== undefined && isDone(state.status));
  return {
    event,
    ...(event.moduleCode !== undefined ? { moduleCode: event.moduleCode } : {}),
    date: event.start,
    ...(event.startMinute !== undefined ? { startMinute: event.startMinute } : {}),
    sitting: event.resit ? "resit" : "main",
    interimTest: event.interimTest,
    estimated: event.estimated,
    ...(event.unofficial ? { unofficial: true as const } : {}),
    done,
    open: !done && event.start >= today,
    ...(state ? { moduleStatus: state.status } : {}),
  };
}

const byTime = (a: Exam, b: Exam) =>
  compareByTime(
    { date: a.date, minute: a.startMinute, title: a.event.title },
    { date: b.date, minute: b.startMinute, title: b.event.title },
  );

/** All relevant, visible exams, one per module, day and kind (an interim test never hides the exam on the same day). */
export function allExams(data: EventData, today: IsoDate): Exam[] {
  const kept = new Map<string, StudyEvent>();
  const loose: StudyEvent[] = [];
  for (const event of visibleEvents(data, today)) {
    if (event.category !== "exam" || (event.end !== undefined && event.end > event.start)) continue;
    // An exam only Alma has is a second one of its module where the day has another (`withAlmaExams`).
    if (event.moduleCode === undefined || event.source === "alma") {
      loose.push(event);
      continue;
    }
    const key = `${event.moduleCode}|${event.start}|${event.interimTest ? "interim" : "exam"}`;
    const existing = kept.get(key);
    if (!existing || PRECEDENCE[event.source] < PRECEDENCE[existing.source]) kept.set(key, event);
  }
  return [...kept.values(), ...loose].map((event) => examFrom(event, data, today)).sort(byTime);
}

/**
 * Does an exam belong to the sitting that counts for its module? `sitting` asks for a specific one instead of the choice. The one
 * Alma has the student registered for always counts.
 */
export function inChosenSitting(exam: Exam, state: ModuleState | undefined, sitting?: ExamSitting): boolean {
  if (exam.interimTest || (exam.event.alma && sitting === undefined)) return true;
  const chosen = sitting ?? state?.examSitting ?? "main";
  if (chosen === "resit") return exam.sitting === "resit";
  return exam.sitting === "main" || state?.status === "failed";
}

/** Registered for this exam: as Alma lists it, else as the student ticked the module. An interim test needs no registration. */
export function isRegistered({ event, interimTest, moduleStatus }: Exam): boolean {
  if (interimTest) return false;
  return event.alma !== undefined || (moduleStatus === "registered" && event.almaStatus === undefined);
}

/** Exams in the chosen sitting of their module, interim tests included (flagged). */
export function examsInChosenSitting(data: EventData, today: IsoDate): Exam[] {
  return allExams(data, today).filter((exam) =>
    inChosenSitting(exam, exam.moduleCode === undefined ? undefined : stateOf(data.modules, exam.moduleCode)),
  );
}

/**
 * The semester an exam belongs to: the one Alma books it for or a state exam's own, else its exam period's (the winter's
 * Nachholtermin runs into April), else the one of its day.
 */
export function examSemester(exam: Exam, calendar: SemesterCalendar): SemesterName {
  const { alma, semester } = exam.event;
  return alma?.semester ?? semester ?? examDateSemester(exam.date, exam.sitting, calendar);
}

/** The exams' data with the calendar, which places an exam in its semester (`examSemester`). */
export type ExamData = EventData & { calendar: SemesterCalendar };

/**
 * An exam of a module the student passed or had recognised in a semester before the exam's (the module's "Semester",
 * `plannedSemester`): another cohort's date, not one the student writes or wrote; once the day had passed, Prüfungen and the
 * module page read "bestanden" with the old grade on it. The field is the student's own (no import fills it), so the rule only
 * hides what nothing marks as the student's: without that semester the app can't tell and keeps the exam; an exam the student
 * entered or ticked, or Alma has them registered for, stays; and so does every exam of a module on a later attempt, whose
 * "Semester" may still be the first try's (failed then, passed on the retake here). Interim tests are not the module's exam.
 */
export function doneInEarlierSemester(
  exam: Exam,
  data: Pick<ExamData, "modules" | "eventStates" | "calendar">,
): boolean {
  if (exam.interimTest || exam.moduleCode === undefined) return false;
  if (exam.event.source === "own" || exam.event.alma) return false;
  if (eventStateOf(data.eventStates, exam.event.id)?.done === true) return false;
  const state = stateOf(data.modules, exam.moduleCode);
  if (state?.plannedSemester === undefined || !isDone(state.status) || (state.attempt ?? 1) > 1) return false;
  return compareSemesters(state.plannedSemester, examSemester(exam, data.calendar)) < 0;
}

/**
 * An exam that is not the student's, which Prüfungen and Termine leave out: one still ahead of a module passed or recognised,
 * as for `examOf`, and another cohort's of a module done in an earlier semester (`doneInEarlierSemester`), also once written.
 */
export function notStudentsExam(
  exam: Exam,
  data: Pick<ExamData, "modules" | "eventStates" | "calendar">,
  today: IsoDate,
): boolean {
  const passedAhead =
    exam.date >= today && !exam.interimTest && exam.moduleStatus !== undefined && isDone(exam.moduleStatus);
  return passedAhead || doneInEarlierSemester(exam, data);
}

/**
 * The next `count` open exams, no interim tests. Exams on the same day as the last one are all included, so a second exam on
 * that day is never dropped.
 */
export function upcomingExams(data: EventData, today: IsoDate, count: number): Exam[] {
  const open = examsInChosenSitting(data, today).filter((exam) => exam.open && !exam.interimTest);
  const result = open.slice(0, Math.max(0, count));
  const last = result[result.length - 1];
  if (last) for (const exam of open.slice(result.length)) if (exam.date === last.date) result.push(exam);
  return result;
}

/**
 * The exam of a module: the next open one in the chosen sitting, else the last one written or ticked. Once the module is passed
 * or recognised only an exam that has taken place counts; a later date is no exam for this student any more, nor is another
 * cohort's of a semester after the module's (`doneInEarlierSemester`).
 */
export function examOf(data: ExamData, today: IsoDate, code: ModuleCode, sitting?: ExamSitting): Exam | null {
  const state = stateOf(data.modules, code);
  const exams = allExams(data, today).filter(
    (exam) =>
      exam.moduleCode === code &&
      !exam.interimTest &&
      inChosenSitting(exam, state, sitting) &&
      !doneInEarlierSemester(exam, data),
  );
  if (state && isDone(state.status)) return exams.filter((exam) => exam.date <= today).pop() ?? null;
  return exams.find((exam) => exam.open) ?? exams[exams.length - 1] ?? null;
}
