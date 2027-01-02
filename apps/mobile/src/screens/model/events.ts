/** German lines for events, deadlines, exams and registration windows, shared by Heute, Termine, Studium and the event detail. */
import {
  isPeerFeedback,
  lastDay,
  type AgendaRow,
  type Deadline,
  type Exam,
  type IsoDate,
  type Registration,
  type StudyEvent,
} from "@studium-autopilot/core";
import { groupLabel } from "../dates/groups";
import {
  dateWithDistance,
  distance,
  eventKindOf,
  guessState,
  joinParts,
  partAfter,
  shortDate,
  time,
  timeRange,
  type Tone,
} from "../../ui/text";

/** The event detail, pushed over whichever page lists the event. */
export function eventHref(id: string) {
  return { pathname: "/termine/[id]", params: { id } } as const;
}

/**
 * An exam Prüfungen lists, as a path: Prüfungen opens its row there and scrolls to it, as the exam has no page of its own
 * (Philip, 16.12.: the page repeated the row and offered only a note and a switch Alma answers).
 */
export function examPath(id: string): string {
  return `/pruefungen?pruefung=${encodeURIComponent(id)}`;
}

/**
 * A registration window whose one date is its opening and that names no closing day ("ab 18:00 · ILIAS-Kurs S100"): open from
 * then on, as Anmeldungen lists it ("läuft seit Do 15.10., 18:00"). Its last day is its first, so "Vergangen" called it "vor 32
 * Tagen" while it ran (17.11.). A talk's registration ends with the talk, also one that opens on the talk's day, so the talk
 * still ends with its day.
 */
export function openEnded(event: StudyEvent): boolean {
  const window = event.registration;
  return (
    window?.from !== undefined &&
    window.until === undefined &&
    window.from === lastDay(event) &&
    event.category !== "event"
  );
}

/** "Mo 19.10. · in 5 Tagen · 10:00–12:00"; a window without an end that opened before today "läuft · seit Do 15.10. · 18:00". */
export function eventWhen(event: StudyEvent, today: IsoDate): string {
  if (openEnded(event) && event.start < today)
    return joinParts("läuft", `seit ${shortDate(event.start, today)}`, timeRange(event.startMinute, undefined));
  const end = lastDay(event);
  if (end > event.start) {
    if (event.start <= today && today <= end)
      return joinParts("läuft", `bis ${shortDate(end, today)}`, event.endMinute !== undefined && time(event.endMinute));
    return joinParts(`${shortDate(event.start, today)} – ${shortDate(end, today)}`, eventDistance(event, today));
  }
  return joinParts(dateWithDistance(event.start, today), timeRange(event.startMinute, event.endMinute));
}

/**
 * How far off an event is: to its start while ahead, from its end once over, as Anmeldungen counts a closed window ("vor 18
 * Tagen" for a window that closed then, not the 24 days since it opened).
 */
export function eventDistance(event: StudyEvent, today: IsoDate): string {
  const end = lastDay(event);
  return distance(end < today ? end : event.start, today);
}

/**
 * "läuft · bis Mo 25.10. · 23:59" or "Mi 11.11. · in 2 Tagen · 12:00"; a period still to open says that it opens, never its
 * opening day as if it were due then: "öffnet morgen, 16:00 · bis Mo 15.02."; a period over by today (a week card's past days) as
 * Termine says it, "Mo 01.03. – Di 09.03. · gestern", never "läuft" (re-review 18.11.).
 */
export function deadlineWhen(deadline: Deadline, today: IsoDate): string {
  const clock = deadline.keyMinute !== undefined ? time(deadline.keyMinute) : null;
  if (deadline.running) return joinParts("läuft", `bis ${shortDate(deadline.end, today)}`, clock);
  if (deadline.end < today && deadline.end > deadline.start) return eventWhen(deadline.event, today);
  if (deadline.end > deadline.start) {
    const opens = deadline.event.startMinute;
    return joinParts(
      `öffnet ${distance(deadline.start, today)}${opens !== undefined ? `, ${time(opens)}` : ""}`,
      `bis ${shortDate(deadline.end, today)}`,
      clock,
    );
  }
  return joinParts(dateWithDistance(deadline.start, today), clock);
}

/**
 * A registration window's row in the week card, in the deadline rows' words (its `phase` is as of the day the week is seen
 * from): "läuft · bis Mi 10.03. · 23:59", "läuft · seit Do 15.10. · 18:00" where it has no end, "Mi 10.03. · in 112 Tagen ·
 * 09:00" where it opens then, "Di 09.03. · gestern" once closed. Its end is the day it closes (`closes`), as Anmeldungen and the
 * reminders read it: a talk's window that names only its opening closes with the talk, "läuft · bis Fr 12.03.", not "seit" its
 * opening (review 20.11.).
 */
export function registrationWhen(window: Registration, today: IsoDate): string {
  const closing = window.closes;
  const from = window.from !== undefined ? shortDate(window.from, today) : null;
  const until = closing !== undefined ? shortDate(closing, today) : null;
  const fromClock = window.fromMinute !== undefined ? time(window.fromMinute) : null;
  const untilClock = window.untilMinute !== undefined ? time(window.untilMinute) : null;
  if (window.phase === "open")
    return joinParts("läuft", until ? `bis ${until}` : from ? `seit ${from}` : null, until ? untilClock : fromClock);
  if (window.phase === "upcoming")
    return joinParts(window.from !== undefined ? dateWithDistance(window.from, today) : "demnächst", fromClock);
  return closing !== undefined ? joinParts(dateWithDistance(closing, today), untilClock) : "vorbei";
}

export function examWhen(exam: Exam, today: IsoDate): string {
  return joinParts(dateWithDistance(exam.date, today), timeRange(exam.startMinute, exam.event.endMinute));
}

const OPTIONAL_IN_TITLE = /\s*\(freiwillig\)/gi;

/**
 * The title without "(freiwillig)": the "freiwillig" pill says it. A parallel group's own enrollment window names the group. An
 * ILIAS peer-feedback deadline carries its assignment's title, as the submission does: "Feedback" in front tells them apart.
 */
export function eventTitle(event: StudyEvent): string {
  const title = event.title.replace(OPTIONAL_IN_TITLE, "").trim();
  const group = groupLabel(event.course?.group);
  const named = isPeerFeedback(event) ? `Feedback: ${title}` : title;
  return group ? `${named}, ${group}` : named;
}

/** The weeks an oral state exam lies in, under its title: "bis Do 25.03. · in 49 Tagen", "läuft · bis Do 25.03.". */
export function weeksText({ start, end }: Pick<StudyEvent, "start" | "end">, today: IsoDate): string {
  const until = end ? `bis ${shortDate(end, today)}` : null;
  return start > today ? joinParts(until, distance(start, today)) : joinParts("läuft", until);
}

/** Flagged optional, or the source only wrote it into the title. */
export function isOptional(event: StudyEvent): boolean {
  return event.optional || /\(freiwillig\)/i.test(event.title);
}

/**
 * "Zwischentest", or the sitting of a real exam. Haupttermin and Nachholtermin come only from the central data; an own, ILIAS
 * or Alma entry doesn't know its sitting.
 */
export function examSittingLabel(event: StudyEvent): string | null {
  if (event.interimTest) return "Zwischentest";
  if (event.category !== "exam" || event.source !== "central") return null;
  return event.resit ? "Nachholtermin" : "Haupttermin";
}

/**
 * The states of an event, at most two; "inoffiziell" first, so it is never the one left out. A date for one weekday's groups
 * while the student's group isn't known says "je nach Gruppe" (`forMyGroups`): why a sheet stands there once per weekday.
 */
export function eventPills(event: StudyEvent): EventPill[] {
  const pills: EventPill[] = [];
  const sitting = examSittingLabel(event);
  const guess = guessState(event);
  if (event.unofficial && guess) pills.push(guess);
  // "Zwischentest 1 S100 Mathe" says it already.
  if (sitting && !eventTitle(event).toLowerCase().includes(sitting.toLowerCase()))
    pills.push({ label: sitting, tone: event.interimTest ? "info" : "neutral" });
  if (!event.unofficial && guess) pills.push(guess);
  if (event.forGroups?.unsure) pills.push({ label: "je nach Gruppe", tone: "neutral" });
  if (isOptional(event)) pills.push({ label: "freiwillig", tone: "neutral" });
  return pills.slice(0, 2);
}

export interface EventPill {
  label: string;
  tone: Tone;
  /** "inoffiziell" leads with ⓘ where a pill shows it. */
  symbol?: "info.circle";
}

/** Words that say a title is a registration's already ("Prüfungsanmeldung", "Anmeldefrist …", "Belegfrist", "Bewerbung"). */
const SAYS_REGISTRATION = /anmeld|beleg|bewerb/i;

/** Set in front of what a registration is for. */
export const REGISTRATION = "Anmeldung";

/** A registration window's row names what it is for and that it is the registration: "Anmeldung: Vortrag Versicherungen". */
export function registrationTitle(event: StudyEvent): string {
  const title = eventTitle(event);
  return SAYS_REGISTRATION.test(title) ? title : `${REGISTRATION}: ${title}`;
}

export function agendaTitle(row: AgendaRow): string {
  return row.kind === "registration" ? registrationTitle(row.registration.event) : eventTitle(agendaEvent(row));
}

export function agendaEvent(row: AgendaRow): StudyEvent {
  if (row.kind === "registration") return row.registration.event;
  return row.kind === "deadline" ? row.deadline.event : row.kind === "exam" ? row.exam.event : row.event;
}

/** The kind a row's date block is coloured by: a registration window's a deadline's, whatever it registers for (a talk). */
export function agendaKind(row: AgendaRow): ReturnType<typeof eventKindOf> {
  return row.kind === "registration" ? "deadline" : eventKindOf(agendaEvent(row));
}

/**
 * A line beside a date block that shows `date`, without that date: "in 2 Tagen · 12:00" for "Mi 11.11. · in 2 Tagen · 12:00",
 * and a period from that day keeps its last, "bis Fr 12.03. · in 110 Tagen" (Heute's lists repeated "Mo 08.03. – Fr 12.03."
 * beside "Mo 08.03.", review 21.11.); null where the line doesn't begin with the date.
 */
export function besideDate(when: string, date: string): string | null {
  if (when.startsWith(`${date} – `)) return `bis ${when.slice(date.length + 3)}`;
  return partAfter(when, date);
}

/**
 * The row's line when a date block in front of it already shows the day (`besideDate`): "in 2 Tagen · 12:00 · S100", the module
 * as `module` names it (Heute's lists: as the week's boxes, "Mathe" on an iPhone, `weekModuleName`); nothing where the title
 * names it already ("Zwischentest 2 S100 Mathe" read "… · Mathe" again, "Klausur Global Strategy" "… · Global Strategy", review
 * 17.11.).
 */
export function agendaMeta(row: AgendaRow, today: IsoDate, module: (code: string) => string = (code) => code): string {
  const when = agendaWhen(row, today);
  const event = agendaEvent(row);
  const code = event.moduleCode;
  const named = code ? module(code) : undefined;
  const said = code && named ? [code, named].some((words) => ` ${eventTitle(event)} `.includes(` ${words} `)) : false;
  return joinParts(besideDate(when, shortDate(row.date, today)) ?? when, said ? undefined : named);
}

export function agendaWhen(row: AgendaRow, today: IsoDate): string {
  if (row.kind === "registration") return registrationWhen(row.registration, today);
  if (row.kind === "deadline") return deadlineWhen(row.deadline, today);
  if (row.kind === "exam") return examWhen(row.exam, today);
  return row.running ? joinParts("läuft", `bis ${shortDate(lastDay(row.event), today)}`) : eventWhen(row.event, today);
}
