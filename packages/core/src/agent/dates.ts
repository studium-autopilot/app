/**
 * The agent's dates: deadlines, exams of the chosen sitting, registration windows and the other events the student follows, in
 * one window, by the same rules as the app's lists (`visibleEvents`, `examsInChosenSitting`, `registrations`). Done ones stay,
 * flagged, so an agent can answer "what did I hand in". A deadline that is a registration window is one registration row, never
 * twice; a talk with a window keeps its own day as an event row beside its window's, as Termine and Anmeldungen show the two.
 */
import type { StudyEvent } from "../events/types";
import { isPeerFeedback } from "../sources/iliasDeadlines";
import { withoutPassword } from "../sources/password";
import type { StudyData } from "../study/data";
import { examsInChosenSitting } from "../study/exams/exams";
import { registrations, type Registration } from "../study/exams/registrations";
import { compareByTime, eventStateOf, lastDay, visibleEvents } from "../study/exams/relevance";
import { truncate } from "../text";
import type { IsoDate } from "../time/isoDate";
import { AGENT_INFO_CHARS, type AgentDate, type AgentDateKind, type AgentDays } from "./types";

/** ILIAS titles can carry a course's join password; central and own titles are checked or the student's. */
export const agentTitle = (event: Pick<StudyEvent, "source" | "title">) =>
  event.source === "ilias" ? withoutPassword(event.title) : event.title;

/** An event as an agent date row of `kind`. */
export function agentDate(event: StudyEvent, kind: AgentDateKind, done: boolean): AgentDate {
  // A shared window's text holds each subject's own, cut one by one when it was joined.
  const room = event.sharedBy ? Infinity : AGENT_INFO_CHARS;
  const info = event.info === undefined || event.source === "ilias" ? undefined : truncate(event.info, room);
  return {
    id: event.id,
    kind,
    title: agentTitle(event),
    date: event.start,
    ...(event.end !== undefined && event.end > event.start ? { endDate: event.end } : {}),
    ...(event.startMinute !== undefined ? { start: event.startMinute } : {}),
    ...(event.endMinute !== undefined ? { end: event.endMinute } : {}),
    ...(event.place ? { place: event.place } : {}),
    ...(event.moduleCode !== undefined ? { module: event.moduleCode } : {}),
    // The connector refuses a snapshot with a source it doesn't know; the registration is the student's, and its link is Alma's.
    source: event.source === "alma" ? "own" : event.source,
    estimated: event.estimated,
    ...(event.unofficial ? { unofficial: true as const } : {}),
    ...(isPeerFeedback(event) ? { peerFeedback: true as const } : {}),
    done,
    ...(info ? { info } : {}),
    ...(event.sourceUrl ? { link: event.sourceUrl } : {}),
  };
}

/**
 * A row of Anmeldungen (`registrations`, or `centralRegistrations` for no one) as an agent date: dated by its opening, else its
 * end, closing and in the phase of the row, which for a talk and its "Anmeldefrist" entry is the entry's end, not the talk's day.
 * A row named by a talk says the window alone: the talk's day, hours and venue are its event row's (`otherKind`). Beside the
 * window's day its hours read as when the window opens ("01.03., 18:15"), which Anmeldungen never says; its place is where to
 * register. Its info and link are those of the window's entry merged into it (`windowEntryText`), else the talk's.
 * `events` are the events the rows were made of, by id.
 */
export function registrationDate(window: Registration, events: ReadonlyMap<string, StudyEvent>): AgentDate {
  const row = agentDate(window.event, "registration", window.registered);
  const { endDate: _endDate, start: _start, end: _end, place: _place, ...windowOnly } = row;
  return {
    ...(isWindowEntry(window.event) ? row : { ...windowOnly, ...windowEntryText(window, events) }),
    date: window.from ?? window.until ?? window.event.start,
    ...(window.place ? { place: window.place } : {}),
    registration: {
      ...(window.from !== undefined ? { opens: window.from } : {}),
      ...(window.fromMinute !== undefined ? { opensAt: window.fromMinute } : {}),
      ...(window.closes !== undefined ? { closes: window.closes } : {}),
      ...(window.untilMinute !== undefined ? { closesAt: window.untilMinute } : {}),
      phase: window.phase,
      registered: window.registered,
    },
  };
}

/**
 * The info and link of the entry a talk's window row merged (its "Anmeldefrist …": how and where to register, what to send), as
 * Termine shows that entry, which has no row of its own for an agent. The talk's own are on its event row; they stay here only
 * where no such entry has any.
 */
function windowEntryText(
  window: Registration,
  events: ReadonlyMap<string, StudyEvent>,
): Pick<AgentDate, "info" | "link"> {
  const merged = window.eventIds.flatMap((id) => {
    const event = events.get(id);
    return event && event.id !== window.event.id && isWindowEntry(event)
      ? [agentDate(event, "registration", window.registered)]
      : [];
  });
  const info = merged.find((entry) => entry.info)?.info;
  const link = merged.find((entry) => entry.link)?.link;
  return { ...(info ? { info } : {}), ...(link ? { link } : {}) };
}

/**
 * An entry that is its registration window, its days and hours the window's: a deadline ("Anmeldefrist …", "Prüfungsanmeldung",
 * Alma's window of a course), or an ILIAS group's sign-up the student is in, which Termine leaves out (`calendarEvents`).
 * Anything else with a window (a talk with "Anmeldung bis …") is a date of its own on its day.
 */
function isWindowEntry(event: StudyEvent): boolean {
  const window = event.registration;
  if (!window || (window.from === undefined && window.until === undefined)) return false;
  return event.category === "deadline" || window.registered === true;
}

/**
 * The row an event has of its own. None for a registration window (its registration row is it), for teaching of a module
 * (exercise start, room change: the timetable's) and for a single exam (the sitting rule's). A talk with a window keeps its
 * day, as Termine lists it: its window's row is dated by the window, so without this one no row stands on the talk's day.
 */
export function otherKind(event: StudyEvent): AgentDateKind | null {
  if (isWindowEntry(event)) return null;
  if (event.category === "deadline") return "deadline";
  if (event.category === "exam") return event.end !== undefined && event.end > event.start ? "event" : null;
  if (event.category === "teaching" && event.moduleCode !== undefined) return null;
  return "event";
}

export function agentDates(data: StudyData, today: IsoDate, { from, to }: AgentDays): AgentDate[] {
  const inWindow = (start: IsoDate, end: IsoDate) => end >= from && start <= to;
  const rows: AgentDate[] = [];
  for (const event of visibleEvents(data, today)) {
    const kind = otherKind(event);
    if (kind === null || !inWindow(event.start, lastDay(event))) continue;
    rows.push(agentDate(event, kind, eventStateOf(data.eventStates, event.id)?.done === true));
  }
  for (const exam of examsInChosenSitting(data, today)) {
    if (!inWindow(exam.date, exam.date)) continue;
    rows.push({
      ...agentDate(exam.event, "exam", exam.done),
      exam: { sitting: exam.sitting, interimTest: exam.interimTest },
    });
  }
  const byId = new Map([...data.events, ...(data.courseWindows ?? [])].map((event) => [event.id, event]));
  for (const window of registrations(data, today, { horizon: to, closedSince: from }))
    rows.push(registrationDate(window, byId));
  return rows.sort((a, b) =>
    compareByTime({ date: a.date, minute: a.start, title: a.title }, { date: b.date, minute: b.start, title: b.title }),
  );
}
