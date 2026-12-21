import { addDays, daysBetween, type EmptyWeek, type Exam, type IsoDate } from "@studium-autopilot/core";
import { dayStrip, type PeriodStrip, type PinText } from "../../ui/charts/pure";
import { dayOfMonth, distance, shortDate, timeRange, weekdayShort } from "../../ui/text";
import { sharedPill, type StatePill } from "../dates/examState";

/** The strip reaches the last exam within this many days; the ones after it are on Prüfungen. */
export const EXAM_TIME_DAYS = 42;
/** At least a week of days, so one exam tomorrow still sits in a strip rather than filling it. */
const MIN_DAYS = 7;
/**
 * While lectures run, an exam is near from a week before its day to a week after it: the week the student plans around it, and
 * the days after it until the next one (the exams of one sitting before lectures end lie days apart, so the card doesn't go
 * between them).
 */
export const NEAR_DAYS = 7;
/**
 * Two exams at most this far apart leave less than a week between their near days, which the card bridges: two weeks apart, it
 * left for one day (review U8-V4).
 */
const BRIDGE_DAYS = 3 * NEAR_DAYS;
/** Above the week on a narrow layout, a row only for the exams of today and tomorrow (`soonExams`). */
const SOON_DAYS = 1;

export interface ExamTime {
  /** The student's exams and interim tests still to write, by date and time. */
  exams: readonly Exam[];
  /** Today to the last of them, a pin each. */
  strip: PeriodStrip;
  /** Lectures still run: the card stands above the week, which keeps its sessions; else it takes the week's place. */
  aboveWeek: boolean;
}

/**
 * Heute in the exam season (feature 25, Philip 11.11.): the exams the student still writes within six weeks (the chosen sitting
 * of each module, as on Prüfungen). From the end of lectures, when the plan week holds no session, they take the week's place.
 * Before that, while the plan week has sessions, they stand above it once an exam of the student's (not an interim test) is
 * near (`NEAR_DAYS`; the winter's Haupttermin starts a week before lectures end, audit 05.12.), or today lies between two such
 * exams close enough to bridge (`BRIDGE_DAYS`). On a day of a published break (`inBreak`, in a plan week that still has
 * sessions) only an exam ahead counts: one on the break's first day, or right after it, opens the card, one written before
 * the break doesn't keep it (review U8-V5, R2-2). Null otherwise, and the week shows alone: before lectures, in a week of the
 * break, or with no exam near.
 */
export function examTime(
  empty: EmptyWeek | null,
  exams: readonly Exam[],
  today: IsoDate,
  inBreak: boolean,
): ExamTime | null {
  const afterLectures = empty?.kind === "lectureFree";
  const lectures = empty === null || empty.kind === "noSessions";
  if (!afterLectures && !(lectures && examNear(exams, today, inBreak))) return null;
  const ahead = exams.filter((exam) => exam.open && daysBetween(today, exam.date) <= EXAM_TIME_DAYS);
  if (!ahead.length) return null;
  const last = ahead.reduce((end, exam) => (exam.date > end ? exam.date : end), addDays(today, MIN_DAYS - 1));
  return { exams: ahead, strip: dayStrip(today, last, ahead, [], today), aboveWeek: !afterLectures };
}

/**
 * The exams a narrow layout's card gives a row while it stands above the week: today's and tomorrow's, whose time and room the
 * student needs now. The strip pins the others, each a tap from its time (review U8-V2: three rows pushed the week's morning
 * off an iPhone's first screen).
 */
export function soonExams(exams: readonly Exam[], today: IsoDate): readonly Exam[] {
  return exams.filter((exam) => daysBetween(today, exam.date) <= SOON_DAYS);
}

/**
 * The text of an exam's pin on the card. `dated` (a narrow layout above the week, where only today's and tomorrow's exams have
 * a row): its weekday and day under the code, "Sa 30.", since the line under the strip drops a day whose label would collide
 * (review U8 R2-1); otherwise the countdown, the rows having the day. VoiceOver reads the name, the day, the time when the exam
 * has one, and the countdown.
 */
export function examPin(exam: Exam, name: string, today: IsoDate, dated: boolean): PinText {
  const left = distance(exam.date, today);
  const at = timeRange(exam.startMinute, exam.event.endMinute).replace("–", " bis ");
  const label = [name, shortDate(exam.date, today), at, left].filter(Boolean).join(", ");
  return {
    code: exam.moduleCode ?? exam.event.title,
    line: dated ? `${weekdayShort(exam.date)} ${dayOfMonth(exam.date)}.` : left,
    tone: "text",
    label,
  };
}

/**
 * The state the card's head says once: one every exam's row shares, and only when every exam has a row. With rows for today's
 * and tomorrow's alone, a state they share moved into the head as if the other pinned exams had it too (review U8 R2-4).
 */
export function cardShared(
  rows: readonly { exam: Exam; pills: readonly StatePill[] }[],
  exams: readonly Exam[],
): StatePill | null {
  if (exams.some((exam) => !rows.some((row) => row.exam === exam))) return null;
  return sharedPill(rows.map((row) => row.pills));
}

/**
 * An exam of the student's (not an interim test, not done) at most a week ahead or behind, or today between one behind and one
 * ahead that lie at most `BRIDGE_DAYS` apart. In a break only one up to a week ahead: none behind, no bridge.
 */
function examNear(exams: readonly Exam[], today: IsoDate, inBreak: boolean): boolean {
  const counted = exams.filter((exam) => !exam.interimTest && !exam.done);
  if (inBreak)
    return counted.some((exam) => daysBetween(today, exam.date) >= 0 && daysBetween(today, exam.date) <= NEAR_DAYS);
  if (counted.some((exam) => Math.abs(daysBetween(today, exam.date)) <= NEAR_DAYS)) return true;
  return counted.some(
    (before) =>
      before.date <= today &&
      counted.some((after) => after.date >= today && daysBetween(before.date, after.date) <= BRIDGE_DAYS),
  );
}
