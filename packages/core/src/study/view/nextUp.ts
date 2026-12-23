/**
 * Heute's "Als Nächstes": the class or exam a student goes to next, what falls out before it, and the rest of that day. On a day
 * with an exam still to write the exam comes first, whatever class is on (Philip, 23.12.); an interim test stands among the
 * classes by its time, unless its module is passed. A cancelled class is never the next one, and one a break or a day off cancels
 * isn't news.
 */
import type { CourseSeries, Session } from "../../events/types";
import type { BerlinTime } from "../../time/berlin";
import { addDays, type IsoDate } from "../../time/isoDate";
import type { StudyData } from "../data";
import { examsInChosenSitting, type Exam } from "../exams/exams";
import { isDone } from "../plan/status";
import { semesterDates } from "../semester/calendar";
import { semesterOfDate } from "../semester/semesterName";
import { entriesBetween, type Timetable, type TimetableEntry } from "../timetable/sessions";
import { cancelReason } from "../timetable/weekGrid";

export interface NextClass {
  kind: "class";
  session: Session;
  series: CourseSeries;
  /**
   * How many parallel groups of the course meet in this slot while the student's own isn't known (`unsure`): the class may not be
   * theirs, and only a single group's room is worth naming. 0 where the class is the student's.
   */
  groups: number;
}

export type NextItem = NextClass | { kind: "exam"; exam: Exam };

export interface NextUp {
  date: IsoDate;
  /** It has begun and not ended. */
  running: boolean;
  /** What is next: an exam, or every class that runs now, else every one of the earliest start (parallel ones), the sure ones first. */
  lead: readonly NextItem[];
  /** The course's own cancellations ahead of the lead, today or on the lead's day. */
  cancelled: readonly NextClass[];
  /** The rest of the lead's day in time order, its later cancellations included. */
  rest: readonly NextItem[];
}

/** From February's last lecture to April's first, with room to spare (`quietWeek` looks as far). */
const LOOK_AHEAD_DAYS = 210;
/** How long an exam without a published end counts as being written. */
const EXAM_MINUTES = 120;

const dateOf = (item: NextItem) => (item.kind === "exam" ? item.exam.date : item.session.date);
const startOf = (item: NextItem) => (item.kind === "exam" ? (item.exam.startMinute ?? 0) : item.session.startMinute);

function endOf(item: NextItem): number {
  if (item.kind === "class") return item.session.endMinute;
  const { startMinute, event } = item.exam;
  return startMinute === undefined ? 24 * 60 : (event.endMinute ?? startMinute + EXAM_MINUTES);
}

const byTime = (a: NextItem, b: NextItem) =>
  dateOf(a) !== dateOf(b) ? (dateOf(a) < dateOf(b) ? -1 : 1) : startOf(a) - startOf(b) || endOf(a) - endOf(b);

/** A timetable entry per class, the parallel groups of a course whose group isn't known as one where they meet at the same time. */
function classes(entries: readonly TimetableEntry[], unsure: ReadonlyMap<string, string>): NextClass[] {
  const shared = new Map<string, NextClass>();
  const result: NextClass[] = [];
  for (const { session, series } of entries) {
    const course = unsure.get(series.id);
    const item: NextClass = { kind: "class", session, series, groups: course === undefined ? 0 : 1 };
    if (course === undefined) {
      result.push(item);
      continue;
    }
    const slot = [course, session.date, session.startMinute, session.endMinute, session.status === "cancelled"].join(
      "|",
    );
    const first = shared.get(slot);
    if (first) first.groups++;
    else {
      shared.set(slot, item);
      result.push(item);
    }
  }
  return result;
}

/**
 * `unsure`: the series that are a parallel group of a course whose group the student hasn't named, each with its course (a key).
 * Null when neither the timetable nor the dates hold anything ahead.
 */
export function nextUp(
  data: StudyData,
  timetable: Timetable,
  now: BerlinTime,
  unsure: ReadonlyMap<string, string>,
): NextUp | null {
  const over = (item: NextItem) => dateOf(item) === now.date && endOf(item) <= now.minute;
  const all = classes(entriesBetween(timetable, now.date, addDays(now.date, LOOK_AHEAD_DAYS)), unsure).filter(
    (item) => !over(item),
  );
  const held = all.filter((item) => item.session.status !== "cancelled");
  const dropped = all.filter(
    (item) =>
      item.session.status === "cancelled" &&
      cancelReason(item, semesterDates(data.calendar, semesterOfDate(item.session.date))) === "cancelled",
  );
  const exams = examsInChosenSitting(data, now.date)
    .filter((exam) => exam.open && !(exam.moduleStatus !== undefined && isDone(exam.moduleStatus)))
    .map((exam): NextItem => ({ kind: "exam", exam }))
    .filter((item) => !over(item));
  const items = [...held, ...exams].sort(byTime);
  const [first] = items;
  if (!first) return null;
  const date = dateOf(first);
  const day = items.filter((item) => dateOf(item) === date);
  const runs = (item: NextItem) =>
    date === now.date && startOf(item) <= now.minute && !(item.kind === "exam" && item.exam.startMinute === undefined);
  const exam = day.find((item) => item.kind === "exam" && !item.exam.interimTest);
  const running = day.filter(runs);
  const slot = running.length ? running : day.filter((item) => startOf(item) === startOf(first));
  const sure = (item: NextItem) => item.kind === "exam" || item.groups === 0;
  const lead = exam ? [exam] : [...slot.filter(sure), ...slot.filter((item) => !sure(item))];
  const start = Math.min(...lead.map(startOf));
  const ahead = (item: NextClass) =>
    item.session.date === date ? item.session.startMinute <= start : item.session.date === now.date;
  return {
    date,
    running: lead.some(runs),
    lead,
    cancelled: dropped.filter(ahead),
    rest: [
      ...day.filter((item) => !lead.includes(item)),
      ...dropped.filter((item) => item.session.date === date && !ahead(item)),
    ].sort(byTime),
  };
}
