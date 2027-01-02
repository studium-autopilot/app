/**
 * Which events the month calendar shows on which day, by the same relevance rule as every other list. Topics and groups the
 * student doesn't follow are already gone (`isFollowed`, in the study view).
 */
import {
  daysBetween,
  doneWithTwin,
  lastDay,
  moduleShortCode,
  type IsoDate,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { besideDate, eventTitle, eventWhen, openEnded, REGISTRATION } from "../model/events";
import { dateKey, type CalendarDate } from "./calendarDates";
import type { DayPhase, MonthEntry } from "../../ui/charts/pure";
import {
  count as countOf,
  dayOfMonth,
  EVENT_KIND_LABEL,
  eventKindOf,
  guessState,
  isPhaseKind,
  sharedRegistration,
  shortDate,
  weekdayShort,
} from "../../ui/text";

/** A deadline or a registration window: what matters is its opening and closing day, not the days between. */
function isWindow(event: StudyEvent): boolean {
  return eventKindOf(event) === "deadline";
}

/** Whether a window runs today: a registration by its phase, any other between its two days. */
function runs(date: CalendarDate, today: IsoDate): boolean {
  if (date.window) return date.window.phase === "open";
  return isWindow(date) && date.start <= today && today <= lastDay(date) && lastDay(date) > date.start;
}

/** An open registration that closes on `today`: that day's own list holds it. */
export function closesToday(date: CalendarDate, today: IsoDate): boolean {
  return date.window?.phase === "open" && date.window.closes === today;
}

/** Days an event is drawn on: its day, or the first and last day of a period (a window, a week of events). */
export function daysOf(event: StudyEvent): IsoDate[] {
  const end = lastDay(event);
  return end > event.start ? [event.start, end] : [event.start];
}

/**
 * What the month draws: a period as one bar across its days, every other date as a chip on its day. A deadline's window stays
 * a chip on its closing day, and one on its opening day while that lies ahead: a window of six weeks as a bar covered the events
 * (Obsidian took the windows out of the month for that, 15.10.). Done deadlines are left out (one submission from the central data and ILIAS with a tick on
 * either, `doneWithTwin`) and registrations the student is in, and so are the phases, an exam period and a lecture-free entry,
 * which are the ground of their days (`dayPhases`). Lectures leave no mark: one on every weekday would say nothing.
 */
export function monthEntries(events: readonly CalendarDate[], study: StudyData, today: IsoDate): MonthEntry[] {
  const entries: MonthEntry[] = [];
  const done = doneWithTwin(events, study.eventStates);
  for (const event of events) {
    const kind = eventKindOf(event);
    if (isPhaseKind(kind) || done(event) || event.window?.registered) continue;
    const code = event.moduleCode && (moduleShortCode(study.catalog, event.moduleCode) ?? event.moduleCode);
    const named = {
      kind,
      label: chipLabel(event),
      short: chipLabel(event, true),
      ...(code ? { code } : {}),
      ...(guessState(event) ? { unsure: true } : {}),
    };
    const end = lastDay(event);
    if (end > event.start && !isWindow(event)) entries.push({ id: event.id, ...named, first: event.start, last: end });
    else
      for (const day of daysOf(event)) {
        const opens = isWindow(event) && (end > event.start || openEnded(event)) && day === event.start;
        // A window's opening matters until it is open; from then on only its closing day, if it has one, asks something of the student.
        if (opens && day < today) continue;
        const minute = clockMinute(event, day);
        entries.push({
          id: `${dateKey(event)}@${day}`,
          ...named,
          ...(opens ? { opens } : {}),
          first: day,
          last: day,
          ...(minute !== undefined ? { minute } : {}),
        });
      }
  }
  return entries;
}

/**
 * What a chip says: the title, with the module's code in front where the title doesn't name it ("S100 Abgabe Übungsblatt 4").
 * The code alone ("12:00 S100") didn't say what was due (iPad, 11.11.). `short`: the title's name without its subtitle
 * (`shortTitle`), for a chip too narrow for the whole title in two lines; a course's registration names its module last there
 * ("Anmeldung B180"): a code stays with the word after it (`typeset`), and "B180 Anmeldung" ran out of an upright iPad's cell
 * at large text. A window several subjects share gives their number there, the names stand in the day's list.
 */
export function chipLabel(event: StudyEvent, short = false): string {
  if (short && event.moduleCode && event.title.startsWith(`${REGISTRATION}: `))
    return `${REGISTRATION} ${event.moduleCode}`;
  if (short && event.sharedBy) return sharedRegistration(event.sharedBy.length);
  const title = short ? shortTitle(eventTitle(event)) : eventTitle(event);
  return event.moduleCode && !title.includes(event.moduleCode) ? `${event.moduleCode} ${title}` : title;
}

/** Where an aside in brackets opens: after a space ("(englisch)", "(ILIAS)", "(Reihe Studieren mit Plan …)"); not "leicht(er)". */
const ASIDE_OPEN = / +\(/y;
/** What follows a quoted name: "„The Lorelei's Call“: Zugehörigkeit im geteilten Deutschland". */
const AFTER_QUOTE = /“\s*[:–—]\s.*$/;
const SUBTITLE = /: | – | — /g;

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;
const count = (text: string, mark: string) => text.split(mark).length - 1;

/**
 * A title's name, as a month cell can hold it whole: without asides in brackets and without the subtitle after a quoted name,
 * a colon or a dash ("Steuern verstehen – clever fürs Studium sparen mit RWT" → "Steuern verstehen", "Vortrag des College of
 * Fellows „The Lorelei's Call“: Zugehörigkeit …" → "Vortrag des College of Fellows „The Lorelei's Call“"). A name of one word
 * keeps what follows ("UB-Kurs: Einführung in das Universitätsarchiv"), and a dash inside quotes isn't a subtitle. Words stay
 * whole, no "…": the day's list under the month and the event's page give the whole title.
 */
export function shortTitle(title: string): string {
  const bare = withoutAsides(title).trim();
  const named = (wordCount(bare) >= 2 ? bare : title).replace(AFTER_QUOTE, "“");
  for (const match of named.matchAll(SUBTITLE)) {
    const head = named.slice(0, match.index).trim();
    if (wordCount(head) >= 2 && count(head, "„") <= count(head, "“")) return head;
  }
  return named;
}

/**
 * The title without its asides, each to its own closing bracket, with any brackets inside it: one pass over the innermost left
 * "Ringvorlesung Klima (Reihe im Studium Generale)" of "… (Reihe (Teil 2) im Studium Generale)". An aside never closed stays.
 */
function withoutAsides(title: string): string {
  let out = "";
  for (let i = 0; i < title.length;) {
    ASIDE_OPEN.lastIndex = i;
    const close = ASIDE_OPEN.test(title) ? closingBracket(title, ASIDE_OPEN.lastIndex - 1) : -1;
    if (close >= 0) {
      i = close + 1;
      continue;
    }
    out += title[i];
    i += 1;
  }
  return out;
}

/** The index of the bracket that closes the one at `open`, or -1. */
function closingBracket(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth += 1;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

/**
 * The clock time that counts on `day`: when a window closes, on its last day, also where it opened that same morning (a course's
 * registration from 09:00 to 12:00 is due at 12:00); else when the event begins, on the day it begins: a workshop "Fr 14:00–19:00,
 * Sa 09:00–17:00" starts at another time on Saturday, which only its text says. A deadline without an end has its time there.
 */
export function clockMinute(event: StudyEvent, day: IsoDate): number | undefined {
  const closes = isWindow(event) && day === lastDay(event) && (day > event.start || event.endMinute !== undefined);
  if (closes) return event.endMinute;
  return day === event.start ? event.startMinute : undefined;
}

/** An event's time on `day`, for the day's order: `clockMinute`, or when a window closes that opened before; -1 without one. */
export function minuteOn(event: StudyEvent, day: IsoDate): number {
  return (isWindow(event) && event.start < day ? event.endMinute : clockMinute(event, day)) ?? -1;
}

/** A day's events: what the month draws on it, and a window of up to a week on each of its days. */
export function eventsOn<T extends StudyEvent>(events: readonly T[], day: IsoDate): T[] {
  return events
    .filter(
      (event) =>
        event.start <= day &&
        day <= lastDay(event) &&
        (!isWindow(event) || daysOf(event).includes(day) || daysBetween(event.start, lastDay(event)) <= 6),
    )
    .sort((a, b) => minuteOn(a, day) - minuteOn(b, day));
}

/**
 * VoiceOver's name for a day of the month ("Mi 28., 1 Termin"): what the day's list under the month names (`eventsOn`), which
 * includes a short window's middle days and a ticked deadline the month doesn't draw; the drawn count said 0 for a day that
 * opened a list. Then the day's `lectures`, which the month doesn't mark, and the phase its ground shows ("So 14., 0 Termine, vorlesungsfrei"), which VoiceOver doesn't see.
 */
export function dayLabel(
  events: readonly StudyEvent[],
  day: IsoDate,
  phase: DayPhase | null = null,
  lectures = 0,
): string {
  const parts = [
    `${weekdayShort(day)} ${dayOfMonth(day)}.`,
    countOf(eventsOn(events, day).length, "Termin", "Termine"),
    lectures ? countOf(lectures, "Lehrveranstaltung", "Lehrveranstaltungen") : null,
    phase && EVENT_KIND_LABEL[phase.kind],
    phase?.estimated && "geschätzt",
  ];
  return parts.filter(Boolean).join(", ");
}

const byStart = (a: StudyEvent, b: StudyEvent) =>
  a.start < b.start ? -1 : a.start > b.start ? 1 : (a.startMinute ?? -1) - (b.startMinute ?? -1);
/** By the last day, then by start: what ended later sorts later. */
const byEnd = (a: StudyEvent, b: StudyEvent) =>
  lastDay(a) < lastDay(b) ? -1 : lastDay(a) > lastDay(b) ? 1 : byStart(a, b);

/** Open windows by when they close: the day, then the minute (none: the day's end), then as `byStart`. */
const byClosing = (a: StudyEvent, b: StudyEvent) =>
  lastDay(a) === lastDay(b) ? (a.endMinute ?? 1440) - (b.endMinute ?? 1440) || byStart(a, b) : byEnd(a, b);

/** What comes after the selected day, for the "Später" rows. */
export function eventsAfter<T extends StudyEvent>(events: readonly T[], day: IsoDate): T[] {
  return events.filter((event) => event.start > day).sort(byStart);
}

/**
 * "Läuft": every window open today, the next to close first and one without an end last (from the semester's start on, `since`:
 * in April the tutorials of the winter ask nobody to sign up), below them all what asks nothing of the
 * student any more (`settled`: they are in or ticked it), less what the selected day's own list holds. Between its opening and
 * its closing day a window stood in no list, so on 14.01. the exam registration closing on 18.01. was nowhere on the page (UI
 * review 22.12.).
 */
export function openWindows(
  dates: readonly CalendarDate[],
  today: IsoDate,
  day: IsoDate,
  settled: (date: CalendarDate) => boolean,
  since: IsoDate,
): CalendarDate[] {
  const listed = new Set(eventsOn(dates, day));
  return dates
    .filter((date) => runs(date, today) && !listed.has(date) && (!openEnded(date) || since <= date.start))
    .sort(
      (a, b) =>
        Number(settled(a)) - Number(settled(b)) || Number(openEnded(a)) - Number(openEnded(b)) || byClosing(a, b),
    );
}

/**
 * The day a row hangs under: "Später" by the day each date begins, "Vergangen" and "Läuft" (`ended`) by the day it ends, as
 * they are ordered, so a period over stands once under its last day (Philip, 16.11.: under its first day "Mi 14.10." stood
 * between "02.11." and "29.10.", and twice).
 */
export function rowDay(event: StudyEvent, ended = false): IsoDate {
  return ended ? lastDay(event) : event.start;
}

/** Whether the event at `index` begins a day: "Später" and "Vergangen" hang a day's rows under its date block (`rowDay`). */
export function newDay(events: readonly StudyEvent[], index: number, ended = false): boolean {
  const event = events[index];
  const previous = events[index - 1];
  return !event || !previous || rowDay(event, ended) !== rowDay(previous, ended);
}

/**
 * The meta beside a day's date block: the date goes ("morgen · 17:00–18:00"); a period under its first day keeps its last ("bis
 * Do 19.11."), and one over under its last day (`ended`) its whole range, as a closed registration's row does ("Fr 23.10. –
 * Do 29.10. · vor 18 Tagen": "ab Fr 23.10. · vor 18 Tagen" read as if 23.10. were 18 days ago).
 */
export function whenBesideDay(event: StudyEvent, today: IsoDate, ended = false): string {
  const when = eventWhen(event, today);
  if (ended && lastDay(event) > event.start) return when;
  const date = shortDate(event.start, today);
  const rest = besideDate(when, date);
  if (rest !== null) return rest;
  return when === date ? "" : when;
}

/**
 * The meta under the head of `day` ("Heute · Donnerstag, 12. November"): for an event that starts that day as beside a day's
 * block, and without the "heute" the head says (review o2: "Do 12.11. · heute · 18:00" under that head); a period or window
 * that began earlier keeps its own dates, its start not being the head's.
 */
export function whenUnderDay(event: StudyEvent, day: IsoDate, today: IsoDate): string {
  if (event.start !== day) return eventWhen(event, today);
  const when = whenBesideDay(event, today);
  return day === today ? when.replace(/^heute(?: · |$)/, "") : when;
}

/**
 * What ended before `day` since `since` (the semester's start), the latest end first: Obsidian's "Vergangen · 55 Termine". A
 * period over counts from its end ("Fr 23.10. – Do 29.10. · vor 18 Tagen"), so it stands where it ended, under that day's block
 * (`rowDay`), and the distances and the blocks read in order (by start the list read "vor 22, 18, 25 Tagen"). A window that
 * opened without a closing day never ends (`openEnded`), unless it is a talk's.
 */
export function eventsBefore<T extends StudyEvent>(events: readonly T[], day: IsoDate, since: IsoDate): T[] {
  return events
    .filter((event) => lastDay(event) < day && lastDay(event) >= since && !openEnded(event))
    .sort((a, b) => byEnd(b, a));
}
