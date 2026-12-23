/**
 * View model of the week grid (Monday to Friday, plus weekend days that have sessions): boxes with lanes, module colours that stay
 * the same all semester, cancellations (quiet when a break or day off is the reason, a warning when the course itself is
 * cancelled), changes, placeholders for courses that start in a later week, and why a week is empty.
 */
import type { CourseKind, Session, UnofficialHint } from "../../events/types";
import type { ModuleCode } from "../../moduleCode";
import type { BerlinTime } from "../../time/berlin";
import { addDays, isoWeek, mondayOf, weekday, type IsoDate } from "../../time/isoDate";
import { moduleShortCode } from "../catalog/lookup";
import type { ProgrammeCatalog } from "../rules/types";
import { semesterDates, type LectureBreak, type SemesterCalendar, type SemesterDates } from "../semester/calendar";
import { semesterOfDate, type SemesterName } from "../semester/semesterName";
import { weeksBetween } from "../semester/teachingDays";
import { layoutLanes, type LaneLayout } from "./lanes";
import { entriesBetween, moduleColours, type Timetable, type TimetableEntry } from "./sessions";

export type CancelReason = "break" | "dayOff" | "cancelled";

export interface GridItem extends LaneLayout {
  seriesId: string;
  moduleCode?: ModuleCode;
  /**
   * The code as a box with no room for the whole shows it, where the student's catalog shortens it (`withShortCodes`,
   * `moduleShortCode`: "EC1a" for QDS-EC1a). Absent: the whole code.
   */
  shortCode?: string;
  kind: CourseKind;
  title: string;
  group?: string;
  date: IsoDate;
  /** Index into `WeekGrid.days`. */
  column: number;
  startMinute: number;
  endMinute: number;
  /** Drawn extent: lectures fill their academic block (10:15–11:45 is drawn 10:00–12:00), other kinds stand exact. */
  blockStart: number;
  blockEnd: number;
  room?: string;
  online: boolean;
  status: Session["status"];
  cancelReason: CancelReason | null;
  /** The course itself differs this time (changed, or cancelled outside a break): drawn in the warning colour. */
  exception: boolean;
  /** What the cohort's chat says differs this time, confirmed by no official source (`Session.unofficial`); never on a placeholder. */
  unofficial?: UnofficialHint;
  /** 1–6, 0 without module. */
  colour: number;
  /** A course whose first session comes in a later week, drawn pale at its usual slot. */
  placeholder: boolean;
  startsOn?: IsoDate;
  today: boolean;
  now: boolean;
}

export type EmptyWeek =
  | { kind: "break"; break: LectureBreak }
  | { kind: "beforeLectures"; lectureStart: IsoDate }
  | { kind: "lectureFree" }
  | { kind: "noSessions" };

export interface WeekGrid {
  monday: IsoDate;
  isoWeek: number;
  /** Calendar weeks from the week of today: 0 this week, 1 next week (on a weekend the plan week is 1). */
  weeksFromToday: number;
  semester: SemesterName;
  days: readonly IsoDate[];
  /** Grid bounds in minutes after midnight, full hours, the same for every week of the semester. */
  startMinute: number;
  endMinute: number;
  items: readonly GridItem[];
  hasOnline: boolean;
  /** Set when no session takes place this week; then `items` is empty. */
  empty: EmptyWeek | null;
}

const DEFAULT_HOURS = [8, 18] as const;

function blockOf(entry: TimetableEntry): { start: number; end: number } {
  const { startMinute, endMinute } = entry.session;
  if (entry.series.kind !== "lecture") return { start: startMinute, end: endMinute };
  return {
    start: startMinute % 60 === 15 ? startMinute - 15 : startMinute,
    end: endMinute % 60 === 45 ? endMinute + 15 : endMinute,
  };
}

/** Why a session is cancelled: by a break or a day off, or the course itself; null where it takes place. */
export function cancelReason(entry: Pick<TimetableEntry, "session">, semester: SemesterDates): CancelReason | null {
  if (entry.session.status !== "cancelled") return null;
  const date = entry.session.date;
  if (semester.breaks.some((b) => b.start <= date && date <= b.end)) return "break";
  return semester.daysOff.some((day) => day.date === date) ? "dayOff" : "cancelled";
}

function emptyWeek(semester: SemesterDates, monday: IsoDate): EmptyWeek {
  const friday = addDays(monday, 4);
  const inBreak = semester.breaks.find((b) => b.start <= friday && b.end >= monday);
  if (inBreak) return { kind: "break", break: inBreak };
  if (friday < semester.lectureStart) return { kind: "beforeLectures", lectureStart: semester.lectureStart };
  return monday > semester.lectureEnd ? { kind: "lectureFree" } : { kind: "noSessions" };
}

/** Grid bounds from every session of the semester, so the grid doesn't jump from week to week. */
function hourBounds(entries: readonly TimetableEntry[]): { start: number; end: number } {
  const held = entries.filter((entry) => entry.session.status !== "cancelled").map(blockOf);
  if (!held.length) return { start: DEFAULT_HOURS[0] * 60, end: DEFAULT_HOURS[1] * 60 };
  return {
    start: Math.floor(Math.min(...held.map((b) => b.start)) / 60) * 60,
    end: Math.ceil(Math.max(...held.map((b) => b.end)) / 60) * 60,
  };
}

/** Courses of the semester whose first held session lies after this week: one pale box at their first slot. */
function placeholders(
  semesterEntries: readonly TimetableEntry[],
  week: readonly TimetableEntry[],
  monday: IsoDate,
): TimetableEntry[] {
  const sunday = addDays(monday, 6);
  const present = new Set(week.map((entry) => entry.series.id));
  const first = new Map<string, TimetableEntry>();
  for (const entry of semesterEntries) {
    if (entry.session.status === "cancelled" || present.has(entry.series.id) || first.has(entry.series.id)) continue;
    first.set(entry.series.id, entry);
  }
  return [...first.values()]
    .filter((entry) => entry.session.date > sunday)
    .map((entry) => ({
      ...entry,
      session: { ...entry.session, date: addDays(monday, weekday(entry.session.date) - 1) },
    }));
}

export function weekGrid(timetable: Timetable, calendar: SemesterCalendar, monday: IsoDate, now: BerlinTime): WeekGrid {
  const semesterName = semesterOfDate(addDays(monday, 4));
  const semester = semesterDates(calendar, semesterName);
  const semesterEntries = entriesBetween(timetable, semester.start, semester.end).filter(
    (e) => e.series.semester === semesterName,
  );
  const week = entriesBetween(timetable, monday, addDays(monday, 6));
  const bounds = hourBounds([...semesterEntries, ...week]);
  const base = {
    monday,
    isoWeek: isoWeek(monday).week,
    weeksFromToday: weeksBetween(mondayOf(now.date), monday),
    semester: semesterName,
  };
  const takesPlace = week.some(
    (entry) => cancelReason(entry, semester) !== "break" && cancelReason(entry, semester) !== "dayOff",
  );
  if (!takesPlace) {
    const days = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
    return {
      ...base,
      days,
      startMinute: bounds.start,
      endMinute: bounds.end,
      items: [],
      hasOnline: false,
      empty: emptyWeek(semester, monday),
    };
  }
  const later = placeholders(semesterEntries, week, monday);
  const weekend = [5, 6]
    .map((i) => addDays(monday, i))
    .filter((day) => week.some((entry) => entry.session.date === day));
  const days = [...[0, 1, 2, 3, 4].map((i) => addDays(monday, i)), ...weekend];
  const colours = moduleColours(timetable, semesterName);
  const all = [
    ...week.map((entry) => ({ entry, placeholder: false })),
    ...later.map((entry) => ({ entry, placeholder: true })),
  ].filter(({ entry }) => days.includes(entry.session.date));
  const blocks = all.map(({ entry }) => blockOf(entry));
  const lanes = layoutLanes(
    all.map(({ entry, placeholder }, i) => ({
      day: entry.session.date,
      ...(blocks[i] ?? blockOf(entry)),
      placeholder,
    })),
  );
  const items: GridItem[] = all.map(({ entry, placeholder }, i) => {
    const { session, series } = entry;
    const block = blocks[i] ?? blockOf(entry);
    const reason = placeholder ? null : cancelReason(entry, semester);
    const today = session.date === now.date && !placeholder;
    const firstDate = later.includes(entry)
      ? semesterEntries.find((e) => e.series.id === series.id && e.session.status !== "cancelled")?.session.date
      : undefined;
    return {
      ...(lanes[i] ?? { lane: 0, lanes: 1, aside: false, leaveRoom: false }),
      seriesId: series.id,
      ...(series.moduleCode !== undefined ? { moduleCode: series.moduleCode } : {}),
      kind: series.kind,
      title: series.title,
      ...(series.group !== undefined ? { group: series.group } : {}),
      date: session.date,
      column: days.indexOf(session.date),
      startMinute: session.startMinute,
      endMinute: session.endMinute,
      blockStart: block.start,
      blockEnd: block.end,
      ...(session.room !== undefined ? { room: session.room } : {}),
      online: session.online && reason === null,
      status: session.status,
      cancelReason: reason,
      exception: !placeholder && (session.status === "changed" || reason === "cancelled"),
      ...(!placeholder && session.unofficial ? { unofficial: session.unofficial } : {}),
      colour: series.moduleCode !== undefined ? (colours.get(series.moduleCode) ?? 0) : 0,
      placeholder,
      ...(firstDate !== undefined ? { startsOn: firstDate } : {}),
      today,
      now: today && reason === null && session.startMinute <= now.minute && now.minute < session.endMinute,
    };
  });
  return {
    ...base,
    days,
    startMinute: bounds.start,
    endMinute: bounds.end,
    items,
    hasOnline: items.some((i) => i.online),
    empty: null,
  };
}

/** The grid with each item's `shortCode` where the student's catalog shortens its code (`moduleShortCode`). */
export function withShortCodes(grid: WeekGrid, catalog: ProgrammeCatalog): WeekGrid {
  const items = grid.items.map((item) => {
    const short = item.moduleCode === undefined ? item.moduleCode : moduleShortCode(catalog, item.moduleCode);
    return short !== undefined && short !== item.moduleCode ? { ...item, shortCode: short } : item;
  });
  return { ...grid, items };
}
