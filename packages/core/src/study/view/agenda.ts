/**
 * The two dated lists on "Heute": what is due (deadlines and exams, interim tests included, flagged) and other events. Teaching of
 * a module (exercise start, room change) is left out of the event list: it belongs to the week grid and the module.
 */
import type { StudyEvent } from "../../events/types";
import { addDays, type IsoDate } from "../../time/isoDate";
import { deadlines, type Deadline } from "../exams/deadlines";
import { examsInChosenSitting, type Exam } from "../exams/exams";
import type { Registration } from "../exams/registrations";
import { compareByTime, eventStateOf, lastDay, visibleEvents, type EventData } from "../exams/relevance";

export type AgendaRow =
  | { kind: "deadline"; date: IsoDate; minute?: number; deadline: Deadline }
  | { kind: "exam"; date: IsoDate; minute?: number; exam: Exam }
  | { kind: "event"; date: IsoDate; minute?: number; event: StudyEvent; running: boolean }
  /**
   * A registration window no deadline row stands for (a talk's "Anmeldung bis …", Alma's window of a course, one open from its
   * first day with no end), as Anmeldungen lists it, its `phase` as it stands on the day the week is seen from (`weekAgenda` only).
   */
  | { kind: "registration"; date: IsoDate; minute?: number; registration: Registration };

/** The event a row is about: the one a deadline, exam or registration window belongs to. */
export function agendaRowEvent(row: AgendaRow): StudyEvent {
  switch (row.kind) {
    case "deadline":
      return row.deadline.event;
    case "exam":
      return row.exam.event;
    case "registration":
      return row.registration.event;
    case "event":
      return row.event;
  }
}

const titleOf = (row: AgendaRow) => agendaRowEvent(row).title;

function sortRows(rows: AgendaRow[], limit: number | undefined): AgendaRow[] {
  rows.sort((a, b) =>
    compareByTime(
      { date: a.date, minute: a.minute, title: titleOf(a) },
      { date: b.date, minute: b.minute, title: titleOf(b) },
    ),
  );
  return limit === undefined ? rows : rows.slice(0, limit);
}

/** Deadlines starting within `days` (running ones by their end) and open exams within `days`, in date order. */
export function dueSoon(data: EventData, today: IsoDate, days = 30, limit?: number): AgendaRow[] {
  const horizon = addDays(today, days);
  const rows: AgendaRow[] = deadlines(data, today, days).map((deadline) => ({
    kind: "deadline",
    date: deadline.keyDate,
    ...(deadline.keyMinute !== undefined ? { minute: deadline.keyMinute } : {}),
    deadline,
  }));
  for (const exam of examsInChosenSitting(data, today)) {
    if (!exam.open || exam.date > horizon) continue;
    rows.push({
      kind: "exam",
      date: exam.date,
      ...(exam.startMinute !== undefined ? { minute: exam.startMinute } : {}),
      exam,
    });
  }
  return sortRows(rows, limit);
}

/** Social and university events count only today and tomorrow; the student comes for study dates first. */
const SHORT_NOTICE: readonly StudyEvent["category"][] = ["event", "studentCouncil"];

/** Everything else coming within `days` (or running), except deadlines, exams and module teaching. */
export function upcomingEvents(data: EventData, today: IsoDate, days = 14, limit?: number): AgendaRow[] {
  const rows: AgendaRow[] = [];
  for (const event of visibleEvents(data, today)) {
    if (event.category === "deadline" || event.category === "exam") continue;
    if (event.category === "teaching" && event.moduleCode !== undefined) continue;
    if (eventStateOf(data.eventStates, event.id)?.done || lastDay(event) < today) continue;
    const horizon = addDays(today, SHORT_NOTICE.includes(event.category) ? 1 : days);
    if (event.start > horizon) continue;
    const running = event.start < today;
    rows.push({
      kind: "event",
      date: running ? today : event.start,
      ...(event.startMinute !== undefined && !running ? { minute: event.startMinute } : {}),
      event,
      running,
    });
  }
  return sortRows(rows, limit);
}
