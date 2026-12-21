/**
 * What changed in the timetable between two reads of one source (the Alma feed, the central data), so nobody stands in front of
 * an empty lecture hall (Philip, 11.11.: an important change must never go unnoticed). Compared per course, appointment and day:
 * a session that is cancelled now or no longer listed while its appointment goes on after it, that takes place again after all,
 * that moved to another room or time, or a date added to a course whose appointments go on.
 *
 * Only real changes: the first read (nothing stored, after install or sign-in) is the baseline. A course or one of its
 * appointments appearing or going (booked or dropped in Alma, another group of a course with one title) changes nothing, nor does
 * an appointment's end moving earlier, or Alma writing a course's times c.t. instead of nominal. Past days don't count, and an
 * added date only within `ADDED_DAYS`, so a timetable reaching further at a semester's turn adds nothing.
 *
 * Each source is compared with itself, not the merged timetable: the merge's c.t. times, the student's group and the sessions
 * Alma takes over are no changes. `shownChanges` keeps what the student's merged timetable shows.
 */
import type { CourseKind, CourseSeries, Session } from "../events/types";
import type { ModuleCode } from "../moduleCode";
import type { Timetable } from "../study/timetable/sessions";
import { titleKey } from "../text";
import { addDays, daysBetween, type IsoDate } from "../time/isoDate";
import { sameSlot } from "./sameSlot";

/** An added date counts only this many days ahead (today included). */
const ADDED_DAYS = 14;
const CT_MINUTES = 15;

/** A session as the student last knew it, or as it is now. */
export interface SessionSlot {
  startMinute: number;
  endMinute: number;
  room?: string;
  /** Cancelled by the source, or by a free day. */
  cancelled: boolean;
  /** No longer listed, while its appointment goes on after it: a date taken out, or moved to another day. Cancelled too. */
  gone?: true;
}

interface ChangeBase {
  /** `<series>|<date>|<start>` at the first sighting; stays while the change is open. */
  id: string;
  seriesId: string;
  date: IsoDate;
  moduleCode?: ModuleCode;
  courseKind: CourseKind;
  /** When it was found (ms). */
  at: number;
  /** A notification said it; the session's next change reads against what that said. */
  told: boolean;
}

export type SessionChange =
  /** Held before, cancelled or no longer listed now. */
  | (ChangeBase & { kind: "cancelled"; before: SessionSlot; after: SessionSlot })
  /** Cancelled before, held now. */
  | (ChangeBase & { kind: "reinstated"; before: SessionSlot; after: SessionSlot })
  /** Held before and now, in another room (both named) or at another time. */
  | (ChangeBase & { kind: "moved"; before: SessionSlot; after: SessionSlot; room: boolean; time: boolean })
  /** A new date of a course whose appointments go on. */
  | (ChangeBase & { kind: "added"; before: null; after: SessionSlot });

export type SessionChangeKind = SessionChange["kind"];

export type TimetableDiff =
  /** Nothing was stored: this read sets the baseline. */
  { kind: "baseline" } | { kind: "compared"; changes: SessionChange[] };

export interface ChangeClock {
  today: IsoDate;
  /** Now (ms), the changes' `at`. */
  now: number;
}

/** A course's appointment: Alma gives each weekly rule and single date its own; the central data has one per series. */
const appointmentOf = (session: Session) => `${session.seriesId}|${session.appointment ?? ""}`;

export function timetableChanges(before: Timetable, after: Timetable, clock: ChangeClock): TimetableDiff {
  if (!before.sessions.length) return { kind: "baseline" };
  const owners = new Map(after.series.map((series) => [series.id, series]));
  const lastDay = new Map<string, IsoDate>();
  for (const session of after.sessions) {
    const key = appointmentOf(session);
    if (session.date > (lastDay.get(key) ?? "")) lastDay.set(key, session.date);
  }
  // A course goes on when one of its known appointments still has a session from today: then a new date is an added one.
  const goesOn = new Set(
    before.sessions.filter((s) => (lastDay.get(appointmentOf(s)) ?? "") >= clock.today).map((s) => s.seriesId),
  );
  const addedUntil = addDays(clock.today, ADDED_DAYS - 1);
  const changes: SessionChange[] = [];
  const push = (session: Session, first: Session, was: SessionSlot | null, now: SessionSlot) => {
    const series = owners.get(session.seriesId);
    const change = series ? changeOf(base(series, session, first, clock.now), was, now) : null;
    if (change) changes.push(change);
  };
  // Per appointment and day first; what is left over pairs per course and day below.
  const fresh: Session[] = [];
  const missing: Session[] = [];
  const old = byDay(before.sessions, appointmentOf, clock.today);
  for (const [key, sessions] of byDay(after.sessions, appointmentOf, clock.today)) {
    const { pairs, left } = paired(old.get(key) ?? [], sessions);
    old.delete(key);
    for (const [was, now] of pairs) {
      if (was) push(now, was, slotOf(was), slotOf(now));
      else fresh.push(now);
    }
    missing.push(...left);
  }
  for (const sessions of old.values()) missing.push(...sessions);
  // A date taken out of an appointment that still has sessions from today: Alma writes a moved date as an EXDATE plus a single
  // event of its own that day (one session, moved), or moves it to another day (cancelled there while the appointment goes on
  // after it, added on the new day, told however far ahead). An appointment that ended (the student's other group) pairs with
  // nothing.
  const gaps = byDay(
    missing.filter((was) => (lastDay.get(appointmentOf(was)) ?? "") >= clock.today),
    (session) => session.seriesId,
    clock.today,
  );
  const added: Session[] = [];
  for (const [key, sessions] of byDay(fresh, (session) => session.seriesId, clock.today)) {
    const { pairs, left } = paired(gaps.get(key) ?? [], sessions);
    if (left.length) gaps.set(key, left);
    else gaps.delete(key);
    for (const [was, now] of pairs) {
      if (was) push(now, was, slotOf(was), slotOf(now));
      else added.push(now);
    }
  }
  const taken = [...gaps.values()].flat().filter((was) => (lastDay.get(appointmentOf(was)) ?? "") > was.date);
  for (const was of taken) push(was, was, slotOf(was), { ...slotOf(was), cancelled: true, gone: true });
  for (const now of added) {
    const dayMove = taken.some((was) => was.seriesId === now.seriesId && Math.abs(daysBetween(was.date, now.date)) < 7);
    if (goesOn.has(now.seriesId) && (now.date <= addedUntil || dayMove)) push(now, now, null, slotOf(now));
  }
  return { kind: "compared", changes };
}

/**
 * The open changes after a new read: a change of a session that has one open reads against what the student knew, the slot a
 * notification told or else the one before the open change, so several edits read as one and an edit undone before the student
 * heard of it closes it. Past days go.
 */
export function mergeChanges(
  open: readonly SessionChange[],
  found: readonly SessionChange[],
  today: IsoDate,
): SessionChange[] {
  const out = open.filter((change) => change.date >= today);
  for (const change of found) {
    const index = out.findIndex(
      (o) =>
        o.seriesId === change.seriesId &&
        o.date === change.date &&
        (change.before ? sameState(o.after, change.before) : o.after.gone === true),
    );
    const earlier = out[index];
    if (!earlier) {
      out.splice(0, out.length, ...out.filter((o) => o.id !== change.id), change);
      continue;
    }
    const merged = changeOf(
      { ...baseOf(change), id: earlier.id, told: false },
      earlier.told ? earlier.after : earlier.before,
      change.after,
    );
    if (merged) out[index] = merged;
    else out.splice(index, 1);
  }
  return out.sort(byDate);
}

/**
 * The changes the student's timetable shows, in a series not hidden: a session of the series that day in the slot (the merge
 * may give an Alma session its real c.t. times); for a session no longer listed, the series without a held one there that day
 * (a source that later writes it as cancelled keeps it a cancellation).
 */
export function shownChanges(open: readonly SessionChange[], timetable: Timetable): SessionChange[] {
  const days = new Map<string, Session[]>();
  const series = new Set<string>();
  for (const session of timetable.sessions) {
    if (timetable.hiddenSeries?.has(session.seriesId)) continue;
    series.add(session.seriesId);
    const key = `${session.seriesId}|${session.date}`;
    days.set(key, [...(days.get(key) ?? []), session]);
  }
  return open
    .filter((change) => {
      const there = (days.get(`${change.seriesId}|${change.date}`) ?? []).filter((session) =>
        sameSlot(session, change.after),
      );
      return change.after.gone
        ? series.has(change.seriesId) && !there.some((session) => session.status !== "cancelled")
        : there.length > 0;
    })
    .sort(byDate);
}

/** Changes of one course that say the same on several days ("fällt aus" three times, a room change for the rest of the term). */
export interface SessionChangeGroup {
  /** The earliest; its kind, course and new slot stand for all. */
  first: SessionChange;
  /** In date order. */
  dates: IsoDate[];
  ids: string[];
}

/** One group per course and what changed (for a move: the same new room and time), in the order of their first day. */
export function changeGroups(changes: readonly SessionChange[]): SessionChangeGroup[] {
  const groups = new Map<string, SessionChangeGroup>();
  for (const change of [...changes].sort(byDate)) {
    const what =
      change.kind === "moved" || change.kind === "added"
        ? `${change.after.room ?? ""}|${change.after.startMinute}|${change.after.endMinute}`
        : "";
    const key = `${change.seriesId}|${change.kind}|${change.kind === "moved" ? `${change.room}|${change.time}|` : ""}${what}`;
    const group = groups.get(key);
    if (group) {
      group.dates.push(change.date);
      group.ids.push(change.id);
    } else groups.set(key, { first: change, dates: [change.date], ids: [change.id] });
  }
  return [...groups.values()];
}

const byDate = (a: SessionChange, b: SessionChange) =>
  (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
  a.after.startMinute - b.after.startMinute ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Sessions from `today` on by `keyOf` and day, each list in time order. */
function byDay(
  sessions: readonly Session[],
  keyOf: (session: Session) => string,
  today: IsoDate,
): Map<string, Session[]> {
  const out = new Map<string, Session[]>();
  for (const session of sessions) {
    if (session.date < today) continue;
    const key = `${keyOf(session)}|${session.date}`;
    out.set(key, [...(out.get(key) ?? []), session]);
  }
  for (const list of out.values()) list.sort((a, b) => a.startMinute - b.startMinute);
  return out;
}

/** One appointment's sessions of one day: the same start first, then the rest in time order; `left` were paired with none. */
function paired(
  before: readonly Session[],
  after: readonly Session[],
): { pairs: [Session | null, Session][]; left: Session[] } {
  const left = [...before];
  const pairs: [Session | null, Session][] = [];
  const rest: Session[] = [];
  for (const session of after) {
    const same = left.findIndex((b) => b.startMinute === session.startMinute);
    if (same < 0) rest.push(session);
    else pairs.push([left.splice(same, 1)[0] ?? null, session]);
  }
  for (const session of rest) pairs.push([left.shift() ?? null, session]);
  return { pairs, left };
}

function slotOf(session: Session): SessionSlot {
  return {
    startMinute: session.startMinute,
    endMinute: session.endMinute,
    ...(session.room ? { room: session.room } : {}),
    cancelled: session.status === "cancelled",
  };
}

function base(series: CourseSeries, now: Session, first: Session, at: number): ChangeBase {
  return {
    id: `${series.id}|${now.date}|${first.startMinute}`,
    seriesId: series.id,
    date: now.date,
    ...(series.moduleCode ? { moduleCode: series.moduleCode } : {}),
    courseKind: series.kind,
    at,
    told: false,
  };
}

const baseOf = ({ id, seriesId, date, moduleCode, courseKind, at, told }: SessionChange): ChangeBase => ({
  id,
  seriesId,
  date,
  ...(moduleCode ? { moduleCode } : {}),
  courseKind,
  at,
  told,
});

/** A room only counts as changed when both reads name one: a room announced later, or dropped, is no move. */
const otherRoom = (a: SessionSlot, b: SessionSlot) =>
  a.room !== undefined && b.room !== undefined && titleKey(a.room) !== titleKey(b.room);
/** Nominal hours written c.t. (10–12 → 10:15–11:45) or back are the same course time. */
const ctOf = (a: SessionSlot, b: SessionSlot) =>
  b.startMinute === a.startMinute + CT_MINUTES && b.endMinute === a.endMinute - CT_MINUTES;
const otherTime = (a: SessionSlot, b: SessionSlot) =>
  (a.startMinute !== b.startMinute || a.endMinute !== b.endMinute) && !ctOf(a, b) && !ctOf(b, a);
const sameState = (a: SessionSlot, b: SessionSlot) =>
  a.startMinute === b.startMinute &&
  a.endMinute === b.endMinute &&
  a.cancelled === b.cancelled &&
  !a.gone === !b.gone &&
  (a.room ?? "") === (b.room ?? "");

function changeOf(rest: ChangeBase, before: SessionSlot | null, after: SessionSlot): SessionChange | null {
  if (!before) return after.cancelled ? null : { ...rest, kind: "added", before: null, after };
  if (!before.cancelled && after.cancelled) return { ...rest, kind: "cancelled", before, after };
  if (before.cancelled && !after.cancelled) return { ...rest, kind: "reinstated", before, after };
  if (before.cancelled) return null;
  const room = otherRoom(before, after);
  const time = otherTime(before, after);
  return room || time ? { ...rest, kind: "moved", before, after, room, time } : null;
}
