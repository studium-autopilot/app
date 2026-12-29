/**
 * The student's study-plan settings, stored as one row, and the day record of "Heute". A stored value is read field by field:
 * whatever is missing or invalid takes its default, so an old or damaged row never stops the plan.
 */
import type { ModuleCode } from "../moduleCode";
import { isStoredModuleCode } from "../storedModuleCode";
import { isSemesterName, type SemesterName } from "../study/semester/semesterName";
import { isIsoDate, mondayOf, type IsoDate } from "../time/isoDate";
import { TARGET_SHARES } from "./target";
import {
  DEFAULT_DAILY_MINUTES,
  MAX_DAILY_MINUTES,
  minutesForDate,
  normalizeDailyMinutes,
  type TodayPick,
} from "./today";
import type { ChapterKey, WeekFactors } from "./types";

/** "Zeit in dieser Woche": full, ¾, half, ¼ or no time. */
export const WEEK_FACTORS: readonly number[] = [1, 0.75, 0.5, 0.25, 0];

export interface PlanSettings {
  /** Everything understood after 60, 70 or 80 % of the time until the exam; null: from the target grade. */
  sharePercent: number | null;
  /** Learn a chapter before its lecture (on), or only after it. */
  preLearn: boolean;
  /** Study minutes per weekday, Monday first. */
  minutes: readonly number[];
  /** Weeks with less time: Monday → one of `WEEK_FACTORS` below 1. */
  weekFactors: WeekFactors;
  /**
   * "Wo stehst du?" answered for this semester; `from`: the plan starts in that week, null: with the lectures. `at`: when it was
   * answered (ms): what was ticked by then the student knew before the plan began. Answers of older versions have none. `known`:
   * chapters known by then whose tick was written again later (an undone "Wo stehst du?"), so its time no longer says it.
   */
  start: { semester: SemesterName; from: IsoDate | null; at?: number; known?: readonly ChapterKey[] } | null;
  /** Modules whose chapters get time by how often past exams asked for them ("Zeit je Kapitel"). */
  timeByPastExams: readonly ModuleCode[];
}

export const DEFAULT_PLAN_SETTINGS: PlanSettings = {
  sharePercent: null,
  preLearn: true,
  minutes: DEFAULT_DAILY_MINUTES,
  weekFactors: {},
  start: null,
  timeByPastExams: [],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function normalizePlanSettings(raw: unknown): PlanSettings {
  const value = isRecord(raw) ? raw : {};
  const share = value.sharePercent;
  const weekFactors: Record<IsoDate, number> = {};
  if (isRecord(value.weekFactors)) {
    for (const [monday, factor] of Object.entries(value.weekFactors)) {
      if (
        isIsoDate(monday) &&
        mondayOf(monday) === monday &&
        typeof factor === "number" &&
        factor < 1 &&
        WEEK_FACTORS.includes(factor)
      ) {
        weekFactors[monday] = factor;
      }
    }
  }
  const start = isRecord(value.start) ? value.start : null;
  return {
    sharePercent: typeof share === "number" && TARGET_SHARES.some((s) => Math.round(s * 100) === share) ? share : null,
    preLearn: value.preLearn !== false,
    minutes: Array.isArray(value.minutes) ? normalizeDailyMinutes(value.minutes) : DEFAULT_DAILY_MINUTES,
    weekFactors,
    start:
      start && isSemesterName(start.semester) && (start.from === null || isIsoDate(start.from))
        ? {
            semester: start.semester,
            from: start.from === null ? null : mondayOf(start.from as IsoDate),
            ...(typeof start.at === "number" && Number.isFinite(start.at) ? { at: start.at } : {}),
            ...(Array.isArray(start.known) && start.known.some(isText) ? { known: start.known.filter(isText) } : {}),
          }
        : null,
    timeByPastExams: Array.isArray(value.timeByPastExams) ? value.timeByPastExams.filter(isStoredModuleCode) : [],
  };
}

/** Today's record of "Heute": the student's own study minutes for this one day, and the rows checked today as they were. */
export interface PlanDay {
  on: IsoDate;
  minutes: number | null;
  done: readonly TodayPick[];
}

const isMinutes = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_DAILY_MINUTES;
const isShare = (value: unknown): value is number => typeof value === "number" && value >= 0 && value <= 1;
const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

/** A stored checked row; null when it doesn't have the shape of one (an older or damaged record drops just that row). */
function normalizeDone(raw: unknown): TodayPick | null {
  if (
    !isRecord(raw) ||
    !isText(raw.id) ||
    typeof raw.rank !== "number" ||
    !isIsoDate(raw.due) ||
    !isMinutes(raw.minutes)
  )
    return null;
  const base = { id: raw.id, rank: raw.rank, due: raw.due, minutes: raw.minutes };
  const moduleCode = isStoredModuleCode(raw.moduleCode) ? raw.moduleCode : null;
  if (raw.kind === "todo")
    return isText(raw.todoId)
      ? { ...base, kind: "todo", todoId: raw.todoId, ...(moduleCode ? { moduleCode } : {}) }
      : null;
  const parts = Array.isArray(raw.parts) && raw.parts.every(isText) ? (raw.parts as string[]) : null;
  if (raw.kind !== "chapter" || !moduleCode || !isText(raw.key) || !parts || !isShare(raw.from) || !isShare(raw.to))
    return null;
  if (!Number.isInteger(raw.index) || (raw.part !== undefined && !isMinutes(raw.part))) return null;
  return {
    ...base,
    kind: "chapter",
    moduleCode,
    index: raw.index as number,
    key: raw.key,
    from: raw.from,
    to: raw.to,
    parts,
    ...(raw.part !== undefined ? { part: raw.part } : {}),
    overdue: raw.overdue === true,
  };
}

export function normalizePlanDay(raw: unknown): PlanDay | null {
  if (!isRecord(raw) || !isIsoDate(raw.on)) return null;
  const done = new Map<string, TodayPick>();
  for (const row of Array.isArray(raw.done) ? raw.done : []) {
    const pick = normalizeDone(row);
    if (pick) done.set(pick.id, pick);
  }
  return { on: raw.on, minutes: isMinutes(raw.minutes) ? raw.minutes : null, done: [...done.values()] };
}

/** The rows checked on a day: the record's when it is for that day, else none. */
export const doneOn = (day: PlanDay | null, date: IsoDate): readonly TodayPick[] =>
  day?.on === date ? day.done : NONE;
const NONE: readonly TodayPick[] = [];

/** Study minutes on a day: the day's own minutes when the record is for that day, else the weekday's. */
export function minutesOn(settings: PlanSettings, day: PlanDay | null, date: IsoDate): number {
  return day?.on === date && day.minutes !== null ? day.minutes : minutesForDate(settings.minutes, date);
}
