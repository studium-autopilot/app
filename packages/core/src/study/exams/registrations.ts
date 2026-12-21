/**
 * Registration windows (Anmeldung, Belegung) from the explicit `registration` field of events, not from title words. Shown while
 * open or coming within the current semester, and for a week after they close so a missed one is still visible (Anmeldungen
 * keeps the semester's closed ones, as Obsidian's table did: `closedSince`). One window under two titles counts once, so the
 * list and the reminders never show it twice. Alma's windows of the student's courses (`courseWindows`) join the events here.
 */
import type { EventState, StudyEvent } from "../../events/types";
import { compareText } from "../../sources/order";
import { addDays, type IsoDate } from "../../time/isoDate";
import { tickedWindows } from "./enrollmentTicks";
import { eventStateOf, lastDay, visibleEvents, type EventData } from "./relevance";

export type RegistrationPhase = "upcoming" | "open" | "closed";

export interface Registration {
  event: StudyEvent;
  from?: IsoDate;
  fromMinute?: number;
  until?: IsoDate;
  untilMinute?: number;
  /**
   * The last day one can register (`closingDay`): `until`, else the day of the talk a window that names only its opening is
   * for. What every screen and reminder reads as the window's end: `until` alone left such a window open for ever.
   */
  closes?: IsoDate;
  /** Where to register, from the deadline entry ("Alma", "ILIAS-Kurs B110", "Online-Formular"); an event's place is its venue. */
  place?: string;
  phase: RegistrationPhase;
  /**
   * The student is in: an ILIAS group they are in, or a window they ticked off ("Erledigt"), or another window of its course
   * (`tickedWindows`); in a row of two entries, either. Shown so, never rung.
   */
  registered: boolean;
  /** Every entry the row stands for: the event, and the one it was merged with. */
  eventIds: readonly string[];
}

/** Closed windows stay this many days. */
const CLOSED_VISIBLE_DAYS = 7;

export interface RegistrationOptions {
  /** Windows opening after this day are left out (the end of the current semester). */
  horizon: IsoDate;
  /** Closed windows that closed on or after this day stay; by default those of the last week. */
  closedSince?: IsoDate;
}

/** The phase of an event's registration window on `today`. */
export function phaseOf(event: StudyEvent, today: IsoDate): RegistrationPhase {
  return phaseOn({ from: event.registration?.from, closes: closingDay(event) }, today);
}

/**
 * The phase on `day` of a window opening `from` and closing `closes`: a row of `registrations` by its own days, which may close
 * before the event naming it does (a talk and its "Anmeldefrist" entry, `withEntryEnds`).
 */
export function phaseOn(
  window: { from?: IsoDate | undefined; closes?: IsoDate | undefined },
  day: IsoDate,
): RegistrationPhase {
  if (window.from !== undefined && window.from > day) return "upcoming";
  if (window.closes !== undefined && window.closes < day) return "closed";
  return "open";
}

/**
 * The last day one can register: the window's own, else, when it names only its opening day, the last day of the event it is
 * for (a talk: registering ends with the talk, as Termine counts it past after that day), also when it opens on the talk's
 * own day (`angebote.json` allows `anmeldung.ab` on it). A window that is its own entry ("Tutorien-Anmeldung", from its opening
 * on) has no other end and stays open, as Termine never files it under Vergangen.
 */
export function closingDay(event: StudyEvent): IsoDate | undefined {
  const window = event.registration;
  if (window?.until !== undefined) return window.until;
  if (window?.from === undefined) return undefined;
  const end = lastDay(event);
  return end > window.from || (event.category === "event" && end >= window.from) ? end : undefined;
}

/** Open and coming windows first (by opening, else closing day), then the recently closed ones. */
export function registrations(data: EventData, today: IsoDate, options: RegistrationOptions): Registration[] {
  const cutoff = options.closedSince ?? addDays(today, -CLOSED_VISIBLE_DAYS);
  // After merging, so a talk's "Anmeldefrist" entry, which names no end of its own, goes with the talk. Both entries of a row
  // open on the same day, so the horizon may come after it too.
  return windows(data, today).filter(
    (r) => (r.from === undefined || r.from <= options.horizon) && (r.closes === undefined || r.closes >= cutoff),
  );
}

/**
 * The row of the window an event's registration belongs to, whenever it opens or closed, as Anmeldungen words it: the event
 * detail of a talk's "Anmeldestart" entry, which knows no end, closes with the talk as its row does. None for a hidden event.
 */
export function registrationRow(data: EventData, today: IsoDate, eventId: string): Registration | undefined {
  return windows(data, today).find((r) => r.eventIds.includes(eventId));
}

/**
 * The central data's windows for no one (the connector's public dates): every one not cancelled, none hidden or ticked off,
 * one row each as `registrations` makes them, so an agent reads the closing day Anmeldungen shows (a talk's closes on its
 * "Anmeldefrist" entry's end, not on its own day).
 */
export function centralRegistrations(events: readonly StudyEvent[], today: IsoDate): Registration[] {
  return rowsOf(
    events.filter((event) => !event.cancelled),
    [],
    today,
  );
}

/** Every window of the visible events and Alma's windows of the student's courses, one row each, in `registrations`' order. */
function windows(data: EventData, today: IsoDate): Registration[] {
  const courseWindows = (data.courseWindows ?? []).filter(
    (event) => !event.cancelled && !eventStateOf(data.eventStates, event.id)?.hidden,
  );
  return rowsOf([...visibleEvents(data, today), ...courseWindows], data.eventStates, today);
}

/** One row per window of `events` (`states` say which the student ticked off), merged, in `registrations`' order. */
function rowsOf(events: readonly StudyEvent[], states: readonly EventState[], today: IsoDate): Registration[] {
  const shown: Registration[] = [];
  const ticked = tickedWindows(events, states);
  for (const event of events) {
    const window = event.registration;
    if (!window || (window.from === undefined && window.until === undefined)) continue;
    const closing = closingDay(event);
    const place = event.category === "deadline" ? event.place : undefined;
    const registered = window.registered === true || ticked(event);
    shown.push({
      event,
      ...window,
      ...(closing !== undefined ? { closes: closing } : {}),
      ...(place ? { place } : {}),
      phase: phaseOf(event, today),
      registered,
      eventIds: [event.id],
    });
  }
  const sortKey = (r: Registration) => r.from ?? r.until ?? r.event.start;
  shown.sort((a, b) => {
    if ((a.phase === "closed") !== (b.phase === "closed")) return a.phase === "closed" ? 1 : -1;
    return (
      compareText(sortKey(a), sortKey(b)) ||
      compareText(a.event.title, b.event.title) ||
      compareText(a.event.id, b.event.id)
    );
  });
  const kept: Registration[] = [];
  for (const registration of shown) {
    const index = kept.findIndex((other) => sameWindow(other, registration));
    if (index < 0) kept.push(registration);
    else kept[index] = merge(kept[index] as Registration, registration);
  }
  return withEntryEnds(kept);
}

/**
 * A talk's window that names only its opening and its "Anmeldefrist" entry with an end of its own on or before the talk: one
 * row, closing on the entry's end (`merge`). The entry says when registering really ends; the talk's day is only the latest it
 * can. Only when each is the other's one match: an entry for a series of talks opening together, or two entries for one talk,
 * could belong to either, and taking the first by sort order closed one talk early and hid the entry's row under it. Those stay
 * rows of their own, as they were before. After the rows of one end are merged, so the talk's "Anmeldestart" entry is in its row.
 */
function withEntryEnds(rows: Registration[]): Registration[] {
  const pairs = rows.flatMap((talk) =>
    rows.filter((entry) => mayEnd(talk, entry)).map((entry) => [talk, entry] as const),
  );
  const only = pairs.filter(([talk, entry]) => pairs.filter(([t, e]) => t === talk || e === entry).length === 1);
  const ending = only.filter(([talk, entry]) => (entry.until as IsoDate) <= (talk.closes as IsoDate));
  const ended = new Map(ending.map(([talk, entry]) => [talk, merge(talk, entry)]));
  const joined = new Set(ending.map(([, entry]) => entry));
  return rows.filter((row) => !joined.has(row)).map((row) => ended.get(row) ?? row);
}

/** A talk naming only its opening and a deadline entry with an end of its own, for the same thing from the same day, whatever their ends. */
function mayEnd(talk: Registration, entry: Registration): boolean {
  if (talk.event.category !== "event" || talk.until !== undefined || talk.closes === undefined) return false;
  return (
    entry.event.category === "deadline" &&
    entry.until !== undefined &&
    talk.from === entry.from &&
    sameThing(talk, entry)
  );
}

const ALMA = /\balma\b/i;
const REGISTRATION_WORD = /^(?:anmeldefrist|anmeldeschluss|anmeldung|bewerbungsfrist)\s+(?:für\s+)?/i;
const OPTIONAL_IN_TITLE = /\s*\(freiwillig\)/gi;

/**
 * One row for two entries of a window: named by the thing one registers for ("Steuern verstehen – … mit RWT"), not by its
 * "Anmeldefrist …" entry, and closing and in the phase of the entry that names it (a talk's day, which its "Anmeldefrist"
 * entry lacks), with the times either entry knows (the "Anmeldefrist" often has the closing hour, the event none) and the
 * deadline entry's place to register. Where only the entry names an end of its own, the row closes on it (`withEntryEnds`),
 * not on the talk's day. Beside Alma's window of a course, the other source's entry names the row: its title and state
 * ("angemeldet" for an ILIAS group) are what the student knows it by.
 */
function merge(first: Registration, second: Registration): Registration {
  const named = nameGiver(first, second);
  const other = named === first ? second : first;
  const end =
    named.until === undefined && other.until !== undefined
      ? { until: other.until, closes: other.until, phase: other.phase }
      : {};
  const fromMinute = first.fromMinute ?? second.fromMinute;
  const untilMinute = first.untilMinute ?? second.untilMinute;
  const place = first.place ?? second.place;
  return {
    ...named,
    ...end,
    ...(fromMinute !== undefined ? { fromMinute } : {}),
    ...(untilMinute !== undefined ? { untilMinute } : {}),
    ...(place !== undefined ? { place } : {}),
    registered: first.registered || second.registered,
    eventIds: [...first.eventIds, ...second.eventIds],
  };
}

function nameGiver(first: Registration, second: Registration): Registration {
  if (first.event.course && !second.event.course) return second;
  if (second.event.course && !first.event.course) return first;
  return first.event.category === "deadline" && second.event.category !== "deadline" ? second : first;
}

/** Words too common to tell two titles apart. */
const FILLER = new Set([
  "der",
  "die",
  "das",
  "den",
  "dem",
  "des",
  "und",
  "mit",
  "für",
  "fürs",
  "von",
  "vom",
  "zum",
  "zur",
  "ein",
  "eine",
  "the",
  "and",
  "for",
]);

function comparable(title: string): string {
  return title.replace(OPTIONAL_IN_TITLE, "").trim().replace(REGISTRATION_WORD, "").trim().toLowerCase();
}

function words(title: string): Set<string> {
  return new Set(
    comparable(title)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length >= 3 && !FILLER.has(word)),
  );
}

/**
 * One window under two titles, as the central data writes a registration twice: an "Anmeldefrist …" entry and the event itself
 * with "Anmeldung bis …" ("Anmeldefrist Meet the Big Players" and "Meet the Big Players: 8 Unternehmen"; "Anmeldefrist Steuern
 * verstehen (RWT)" and "Steuern verstehen – clever fürs Studium sparen mit RWT"). Same opening day and end: the same end of
 * their own, or none of their own and the same closing day (two talks of one series opening on the same day close on their own
 * days; a talk's "Anmeldestart" entry knows none).
 */
function sameWindow(a: Registration, b: Registration): boolean {
  if (a.from !== b.from || a.until !== b.until) return false;
  return (a.closes === undefined || b.closes === undefined || a.closes === b.closes) && sameThing(a, b);
}

/**
 * Two entries for the same thing: not two different organising groups, and every telling word of the shorter title in the
 * longer one: "Big Players Abend" on the same day stays. Alma's window of a course and another entry for registering in Alma
 * (its place says so) of the same module are one too, whatever the titles ("Anmeldung Seminar B260 · Alma" in the central
 * dates); an ILIAS group's sign-up is another process and joins only by its title, and two of Alma's windows only by their
 * titles (B321's two courses share theirs).
 */
function sameThing(a: Registration, b: Registration): boolean {
  const other = a.event.course ? (b.event.course ? null : b) : b.event.course ? a : null;
  const courses = a.event.registration?.kind !== "exam" && b.event.registration?.kind !== "exam";
  if (
    other &&
    courses &&
    ALMA.test(other.place ?? "") &&
    a.event.moduleCode !== undefined &&
    a.event.moduleCode === b.event.moduleCode
  )
    return true;
  if (a.event.groupId !== undefined && b.event.groupId !== undefined && a.event.groupId !== b.event.groupId)
    return false;
  const x = comparable(a.event.title);
  const y = comparable(b.event.title);
  if (x === y || x.startsWith(`${y}:`) || y.startsWith(`${x}:`)) return true;
  const [shorter, longer] = [words(a.event.title), words(b.event.title)].sort((p, q) => p.size - q.size) as [
    Set<string>,
    Set<string>,
  ];
  return shorter.size >= 2 && [...shorter].every((word) => longer.has(word));
}
