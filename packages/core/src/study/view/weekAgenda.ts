/**
 * What a week holds besides its sessions, for the week card of a week without any (`QuietWeek`): every deadline, exam and event
 * whose dates overlap its Monday to Sunday, and every registration window Anmeldungen lists that is open on a day of it or
 * closes in it. Not the lists' windows: built on their horizons, a lecture-free week in March, seen from November, lost a
 * registration that opened before it and closed in it, the Fachschaft's and the university's events (the lists keep those to
 * today and tomorrow) and an event that began before it, and then said it held nothing (review 18.11.); built on deadline
 * entries alone it lost a talk's "Anmeldung bis …", Alma's windows of the student's courses and a window open from its first
 * day with no end (re-review 18.11.).
 */
import type { StudyEvent } from "../../events/types";
import { addDays, type IsoDate } from "../../time/isoDate";
import { deadlinesBetween } from "../exams/deadlines";
import { examsInChosenSitting } from "../exams/exams";
import { phaseOn, registrations } from "../exams/registrations";
import { compareByTime, eventStateOf, lastDay, visibleEvents, type EventData } from "../exams/relevance";
import { agendaRowEvent, type AgendaRow } from "./agenda";

/** The week, and the day it is seen from: today within it or after it, else its Monday. */
interface Week {
  monday: IsoDate;
  sunday: IsoDate;
  asOf: IsoDate;
}

/** An entry's days: no `start` where it was open before anyone can say (a window without an opening day), no `end` where it has none. */
interface Span {
  start?: IsoDate | undefined;
  end?: IsoDate | undefined;
  startMinute?: number | undefined;
  endMinute?: number | undefined;
}

/**
 * Where a row stands in the week: its day and hour, and whether it only runs through the week (placed on the day it is seen
 * from), then with its end (`until`; none where it has no end).
 */
interface Place {
  date: IsoDate;
  minute?: number;
  through: boolean;
  until?: IsoDate | undefined;
}

/**
 * Rows in date order, each on a day of the week, as the entry stands on the day the week is seen from: over by then, on its last
 * day (the app says it in the past); running then, a deadline or window on its last day, or on that day when it ends later or
 * never, an event on that day, as the lists place them; still to come, on its first day, an event beginning on that very day
 * too (it is the day's own, not one running through the week). Running means begun and not over: an
 * exhibition that closed yesterday doesn't run today, and a week gone by runs nothing (re-review 18.11.). On a day, its own
 * entries come first, then what only runs through the week, by its end as Fristen orders running windows (what has no end
 * last); by title, six windows closing later in October stood ahead of the Orientierungswochen. Ticked deadlines, windows the
 * student is in, done events, written exams and module teaching (the week grid's) are left out, as in the lists.
 */
export function weekAgenda(data: EventData, today: IsoDate, monday: IsoDate): AgendaRow[] {
  const sunday = addDays(monday, 6);
  const week: Week = { monday, sunday, asOf: today < monday ? monday : today };
  const rows: { row: AgendaRow; place: Place }[] = [];
  const add = (place: Place, row: (at: { date: IsoDate; minute?: number }) => AgendaRow) =>
    rows.push({
      place,
      row: row({ date: place.date, ...(place.minute !== undefined ? { minute: place.minute } : {}) }),
    });
  for (const deadline of deadlinesBetween(data, today, monday, sunday, week.asOf))
    add(placed(spanOf(deadline.event), week), (at) => ({ kind: "deadline", ...at, deadline }));
  // Anmeldungen's windows that are open on a day of the week or close in it (`registrations`), each as it stands on the day the
  // week is seen from; one a deadline row stands for (its own entry, or the entry merged with it) is that row.
  const shown = new Set(rows.map(({ row }) => agendaRowEvent(row).id));
  for (const registration of registrations(data, today, { horizon: sunday, closedSince: monday })) {
    if (registration.registered || registration.eventIds.some((id) => shown.has(id))) continue;
    const span: Span = {
      start: registration.from,
      end: registration.closes,
      startMinute: registration.fromMinute,
      endMinute: registration.untilMinute,
    };
    add(placed(span, week), (at) => ({
      kind: "registration",
      ...at,
      registration: { ...registration, phase: phaseOn(registration, week.asOf) },
    }));
  }
  for (const exam of examsInChosenSitting(data, today)) {
    if (exam.done || exam.date < monday || exam.date > sunday) continue;
    add(
      { date: exam.date, ...(exam.startMinute !== undefined ? { minute: exam.startMinute } : {}), through: false },
      (at) => ({ kind: "exam", ...at, exam }),
    );
  }
  for (const event of visibleEvents(data, today)) {
    if (!listedEvent(event) || eventStateOf(data.eventStates, event.id)?.done) continue;
    if (event.start > sunday || lastDay(event) < monday) continue;
    const end = lastDay(event);
    const running = event.start < week.asOf && week.asOf <= end;
    // Not begun before the day the week is seen from, it stands on its first day, as Termine puts it: through `placed`, a week
    // of events from that very Monday to Friday stood on Friday, behind the days it runs on (review 20.11.).
    const place: Place = running
      ? { date: within(week.asOf, week), through: end > sunday, until: end }
      : end < week.asOf
        ? placed(spanOf(event), week)
        : {
            date: within(event.start, week),
            ...(event.startMinute !== undefined ? { minute: event.startMinute } : {}),
            through: false,
          };
    add(place, (at) => ({ kind: "event", ...at, event, running }));
  }
  return rows.sort(compare).map(({ row }) => row);
}

/** By day; on a day its own entries before what runs through the week, those by their end; then by hour (untimed first) and title. */
function compare(a: { row: AgendaRow; place: Place }, b: { row: AgendaRow; place: Place }): number {
  if (a.row.date !== b.row.date) return a.row.date < b.row.date ? -1 : 1;
  if (a.place.through !== b.place.through) return a.place.through ? 1 : -1;
  if (a.place.through && a.place.until !== b.place.until)
    return a.place.until === undefined ? 1 : b.place.until === undefined ? -1 : a.place.until < b.place.until ? -1 : 1;
  return compareByTime(
    { date: a.row.date, minute: a.row.minute, title: agendaRowEvent(a.row).title },
    { date: b.row.date, minute: b.row.minute, title: agendaRowEvent(b.row).title },
  );
}

function spanOf(event: StudyEvent): Span {
  return { start: event.start, end: lastDay(event), startMinute: event.startMinute, endMinute: event.endMinute };
}

/**
 * The day an entry stands on in the week, and its hour there where it has one: over by the day the week is seen from, its last
 * day; running then, its last day where that is in the week, else the day it is seen from (`through`); still to come, its first
 * day. A day outside the week (a last day after it, seen later) becomes the week's nearest.
 */
function placed(span: Span, week: Week): Place {
  const over = span.end !== undefined && span.end < week.asOf;
  const coming = span.start !== undefined && span.start > week.asOf;
  const end = span.end !== undefined && (over || (!coming && span.end <= week.sunday)) ? span.end : undefined;
  const through = end === undefined && !coming;
  const day = end ?? (coming ? span.start : undefined) ?? week.asOf;
  const date = within(day, week);
  // The hour orders the rows of a day: a span's end hour on its last day, its start hour on its first (a single day's own).
  const minute =
    date !== day
      ? undefined
      : end !== undefined && end !== span.start
        ? span.endMinute
        : day === span.start
          ? span.startMinute
          : undefined;
  return { date, ...(minute !== undefined ? { minute } : {}), through, until: span.end };
}

/** The day itself where it is in the week, else the week's nearest day. */
function within(day: IsoDate, week: Week): IsoDate {
  return day < week.monday ? week.monday : day > week.sunday ? week.sunday : day;
}

/** The events the Termine list shows: not deadlines or exams (their own rows), not a module's teaching (the week grid's). */
function listedEvent(event: StudyEvent): boolean {
  if (event.category === "deadline" || event.category === "exam") return false;
  return !(event.category === "teaching" && event.moduleCode !== undefined);
}
