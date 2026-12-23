/**
 * Which events the month calendar shows on which day, by the same relevance rule as every other list. Topics and groups the
 * student doesn't follow are already gone (`isFollowed`, in the study view).
 */
import {
  daysBetween,
  doneWithTwin,
  examFrom,
  lastDay,
  notStudentsExam,
  visibleEvents,
  type IsoDate,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { besideDate, eventTitle, eventWhen, openEnded } from "../model/events";
import type { DayPhase, MonthEntry } from "../../ui/charts/pure";
import {
  count as countOf,
  dayOfMonth,
  EVENT_KIND_LABEL,
  eventKindOf,
  isPhaseKind,
  shortDate,
  weekdayShort,
} from "../../ui/text";

/**
 * Module teaching lives in the week grid and on the module, not here. Neither does the sign-up window of an ILIAS group the
 * student is in: it says "you are in Gruppe 4", not a date, and Anmeldungen lists it as "angemeldet". As a period it lay across
 * every week of the month and stood in every day's list until April (iPhone, 11.11.). Nor an exam that is not the student's,
 * by Prüfungen' rule (`notStudentsExam`): one ahead of a module passed or recognised (17.11.: Prüfungen left it out, Termine
 * listed it), another cohort's of a module done in an earlier semester (16.11.: Sa 06.02.27 listed "Klausur B110 BWL" of a
 * module passed in WS 2025/26). Each exam event is judged on its own: `allExams` keeps one per module and day and none over
 * several days, so a second one that day and a multi-day one stayed (17.11.).
 */
export function calendarEvents(study: StudyData, today: IsoDate): StudyEvent[] {
  const notStudents = (event: StudyEvent) =>
    event.category === "exam" && notStudentsExam(examFrom(event, study, today), study, today);
  return visibleEvents(study, today).filter(
    (event) =>
      (event.category !== "teaching" || event.moduleCode === undefined) &&
      !event.registration?.registered &&
      !notStudents(event),
  );
}

/** A deadline or a registration window: what matters is its opening and closing day, not the days between. */
function isWindow(event: StudyEvent): boolean {
  return eventKindOf(event) === "deadline" || event.registration !== undefined;
}

/** Days an event is drawn on: its day, or the first and last day of a period (a window, a week of events). */
export function daysOf(event: StudyEvent): IsoDate[] {
  const end = lastDay(event);
  return end > event.start ? [event.start, end] : [event.start];
}

/**
 * What the month draws: a period as one bar across its days, every other date as a chip on its day. A deadline's window stays
 * two chips, its opening and its closing day: a window of six weeks as a bar covered the events (Obsidian took the windows out
 * of the month for that, 15.10.), and Anmeldungen draws the windows on their own axis. Done deadlines are left out (one
 * submission from the central data and ILIAS with a tick on either, `doneWithTwin`), and so are the phases, an exam period
 * and a lecture-free entry, which lie under the days as bands (`dayPhases`).
 */
export function monthEntries(events: readonly StudyEvent[], study: StudyData): MonthEntry[] {
  const entries: MonthEntry[] = [];
  const done = doneWithTwin(events, study.eventStates);
  for (const event of events) {
    const kind = eventKindOf(event);
    if (isPhaseKind(kind) || done(event)) continue;
    const label = chipLabel(event);
    const short = chipLabel(event, true);
    const named = { kind, label, ...(short !== label ? { short } : {}) };
    const end = lastDay(event);
    if (end > event.start && !isWindow(event)) entries.push({ id: event.id, ...named, first: event.start, last: end });
    else
      for (const day of daysOf(event)) {
        const minute = day === event.start ? event.startMinute : event.endMinute;
        entries.push({
          id: `${event.id}@${day}`,
          ...named,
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
 * (`shortTitle`), for a chip too narrow for the whole title in two lines.
 */
export function chipLabel(event: StudyEvent, short = false): string {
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

/** A day's events: what the month draws on it, and a window of up to a week on each of its days. */
export function eventsOn(events: readonly StudyEvent[], day: IsoDate): StudyEvent[] {
  return events
    .filter(
      (event) =>
        event.start <= day &&
        day <= lastDay(event) &&
        (!isWindow(event) || daysOf(event).includes(day) || daysBetween(event.start, lastDay(event)) <= 6),
    )
    .sort((a, b) => (a.startMinute ?? -1) - (b.startMinute ?? -1));
}

/**
 * VoiceOver's name for a day of the month ("Mi 28., 1 Termin"): what the day's list under the month names (`eventsOn`), which
 * includes a short window's middle days and a ticked deadline the month doesn't draw; the drawn count said 0 for a day that
 * opened a list. Then the phase its band shows ("So 14., 0 Termine, vorlesungsfrei"), which VoiceOver doesn't see.
 */
export function dayLabel(events: readonly StudyEvent[], day: IsoDate, phase: DayPhase | null = null): string {
  const parts = [
    `${weekdayShort(day)} ${dayOfMonth(day)}.`,
    countOf(eventsOn(events, day).length, "Termin", "Termine"),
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

/** What comes after the selected day, for the "Später" rows. */
export function eventsAfter(events: readonly StudyEvent[], day: IsoDate, limit = Infinity): StudyEvent[] {
  return events
    .filter((event) => event.start > day)
    .sort(byStart)
    .slice(0, limit);
}

/**
 * "Läuft": every window open today, the next to close first and one without an end last (from the semester's start on, `since`),
 * less what the selected day's own list holds. Between its opening and its closing day a window stood in no list, so on 14.01.
 * the exam registration closing on 18.01. was nowhere on the page (UI review 22.12.).
 */
export function openWindows(events: readonly StudyEvent[], today: IsoDate, day: IsoDate, since: IsoDate): StudyEvent[] {
  const listed = new Set(eventsOn(events, day));
  const runs = (event: StudyEvent) =>
    openEnded(event)
      ? since <= event.start && event.start <= today
      : event.start <= today && today <= lastDay(event) && lastDay(event) > event.start;
  return events
    .filter((event) => isWindow(event) && runs(event) && !listed.has(event))
    .sort((a, b) => Number(openEnded(a)) - Number(openEnded(b)) || byEnd(a, b));
}

/**
 * The day a row hangs under: "Später" by the day each date begins, "Vergangen" and "Läuft" (`ended`) by the day it ends, as they are ordered,
 * so a period over stands once under its last day (Philip, 16.11.: under its first day "Mi 14.10." stood between "02.11." and
 * "29.10.", and twice).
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
 * Do 19.11."), and one over under its last day (`ended`) its whole range, as Anmeldungen writes a closed window ("Fr 23.10. –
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
export function eventsBefore(events: readonly StudyEvent[], day: IsoDate, since: IsoDate): StudyEvent[] {
  return events
    .filter((event) => lastDay(event) < day && lastDay(event) >= since && !openEnded(event))
    .sort((a, b) => byEnd(b, a));
}
