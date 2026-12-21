/**
 * "Heute": what to study today, as much as the student's study time for today allows, mixed from chapter work and to-dos with
 * a near due date (the app adds the flashcard line from the learning day plan).
 *
 * Chapters are suggested by the shares the plan expects, not by due dates: a long chapter that the plan spreads over three
 * weeks shows up in each of them with the part that week needs, so the list is never empty while the plan expects progress
 * and material is there. A chapter with sub-chapters comes as its next unticked sub-chapters, and the row's check ticks exactly
 * those. A chapter without them comes whole, or as a part ("Teil · 45 von 120 Min.") that counts for today only.
 *
 * The day stays put: a checked row stays in the day record (`PlanDay.done`), its minutes count as spent, and the list never
 * refills after a check. Learning ahead happens on the plan (tick next week's chapters) or by raising today's time.
 *
 * Order (rank): 0 overdue chapter work, 1 to-dos due by tomorrow (also up to a week overdue), 2 this week's chapter work in a
 * module with a class today or tomorrow, 3 other chapter work of this week, 4 to-dos due within four days.
 */
import { addDays, compareIsoDate, weekday, type IsoDate } from "../time/isoDate";
import type { ModuleCode } from "../moduleCode";
import { weekIndex, type StudyPlan } from "./plan";
import type { ChapterKey, TimeLevel } from "./types";
import { TIME_FACTOR } from "./weights";

const EPS = 1e-6;

export interface Todo {
  id: string;
  text: string;
  moduleCode?: ModuleCode;
  due?: IsoDate;
  done: boolean;
}

/** Study minutes per weekday, Monday first. */
export const DEFAULT_DAILY_MINUTES: readonly number[] = [120, 120, 120, 120, 120, 60, 0];
export const MAX_DAILY_MINUTES = 720;
export const TODO_MINUTES = 30;
export const MINUTES_PER_PAGE = 2;
export const MINUTES_PER_PART = 20;
export const MINUTES_PER_CHAPTER = 45;

export function normalizeDailyMinutes(values: readonly unknown[] | null | undefined): number[] {
  return DEFAULT_DAILY_MINUTES.map((fallback, i) => {
    const raw = values?.[i];
    const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
    return Number.isInteger(n) && n >= 0 && n <= MAX_DAILY_MINUTES ? n : fallback;
  });
}

export function minutesForDate(daily: readonly number[], date: IsoDate): number {
  return daily[weekday(date) - 1] ?? 0;
}

const round5 = (minutes: number) => Math.max(5, Math.round(minutes / 5) * 5);

/** Time for a whole chapter: 2 minutes per page, else 20 per sub-chapter, else 45; times the time level; at least 15. */
export function chapterMinutes(chapter: { pages: number | null; partCount: number; level: TimeLevel }): number {
  const base = chapter.pages
    ? chapter.pages * MINUTES_PER_PAGE
    : chapter.partCount
      ? chapter.partCount * MINUTES_PER_PART
      : MINUTES_PER_CHAPTER;
  return round5(Math.max(15, base * TIME_FACTOR[chapter.level]));
}

export interface TodayChapter {
  key: ChapterKey;
  weight: number;
  share: number;
  available: boolean;
  reached: boolean;
  /** Minutes for the whole chapter (`chapterMinutes`). */
  minutes: number;
  /** The sub-chapters in order with the student's ticks; empty when the chapter has none. */
  parts: readonly { key: ChapterKey; done: boolean }[];
}

export interface TodayModule {
  moduleCode: ModuleCode;
  chapters: readonly TodayChapter[];
  plan: StudyPlan;
  /** Learn before the lecture (default on). Off: chapters the lecture hasn't reached are left out. */
  preLearn: boolean;
  /** A class of the module today or tomorrow. */
  classSoon: boolean;
}

interface PickBase {
  /** `c|<chapter key>` or `t|<to-do id>`: one row per chapter and per to-do a day. */
  id: string;
  rank: number;
  due: IsoDate;
  /** Today's minutes for the row. */
  minutes: number;
}

export type ChapterPick = PickBase & {
  kind: "chapter";
  moduleCode: ModuleCode;
  index: number;
  key: ChapterKey;
  /** Understood share now and after this row. */
  from: number;
  to: number;
  /** The sub-chapters this row covers, in order; empty when the chapter has none. */
  parts: readonly ChapterKey[];
  /** Only a part of a chapter without sub-chapters: the chapter's whole minutes ("45 von 120 Min."). */
  part?: number;
  overdue: boolean;
};

export type TodayPick = ChapterPick | (PickBase & { kind: "todo"; todoId: string; moduleCode?: ModuleCode });

/** What a row's check ticks: its sub-chapters, else its chapter; nothing for a part or a to-do. */
export function checkKeys(pick: TodayPick): ChapterKey[] {
  if (pick.kind !== "chapter" || pick.part !== undefined) return [];
  return pick.parts.length ? [...pick.parts] : [pick.key];
}

function weekTarget(studyPlan: StudyPlan, index: number): number {
  if (index < 0) return 0;
  if (index >= studyPlan.weeks.length) return studyPlan.total;
  return studyPlan.weeks[index]!.target;
}

function chapterPicks(module: TodayModule, today: IsoDate): TodayPick[] {
  const current = weekIndex(module.plan.weeks, today);
  const previousGoal = weekTarget(module.plan, current - 1);
  const goal = weekTarget(module.plan, current);
  const out: TodayPick[] = [];
  let start = 0;
  module.chapters.forEach((chapter, index) => {
    const from = start;
    start += chapter.weight;
    if (chapter.share >= 1 - EPS || !chapter.available || (!module.preLearn && !chapter.reached)) return;
    const need = (target: number) =>
      chapter.weight > EPS ? Math.min(1, Math.max(0, (target - from) / chapter.weight)) : target >= from - EPS ? 1 : 0;
    const to = need(goal);
    if (to <= chapter.share + EPS) return;
    const overdue = need(previousGoal) > chapter.share + EPS && chapter.reached;
    const pick = {
      kind: "chapter" as const,
      id: `c|${chapter.key}`,
      moduleCode: module.moduleCode,
      index,
      key: chapter.key,
      rank: overdue ? 0 : module.classSoon ? 2 : 3,
      due: module.plan.due[index] ?? today,
      from: chapter.share,
      overdue,
    };
    const open = chapter.parts.filter((p) => !p.done);
    if (open.length) {
      const n = chapter.parts.length;
      const count = Math.min(open.length, Math.max(1, Math.ceil(to * n - EPS) - (n - open.length)));
      out.push({
        ...pick,
        to: (n - open.length + count) / n,
        parts: open.slice(0, count).map((p) => p.key),
        minutes: round5((chapter.minutes * count) / n),
      });
    } else if (to < 1 - EPS) {
      out.push({
        ...pick,
        to,
        parts: [],
        part: chapter.minutes,
        minutes: round5(chapter.minutes * (to - chapter.share)),
      });
    } else {
      out.push({ ...pick, to: 1, parts: [], minutes: round5(chapter.minutes * (1 - chapter.share)) });
    }
  });
  return out;
}

function todoPicks(todos: readonly Todo[], today: IsoDate): TodayPick[] {
  const out: TodayPick[] = [];
  for (const todo of todos) {
    if (todo.done || !todo.due || todo.due < addDays(today, -7)) continue;
    const rank = todo.due <= addDays(today, 1) ? 1 : todo.due <= addDays(today, 4) ? 4 : -1;
    if (rank < 0) continue;
    out.push({
      kind: "todo",
      id: `t|${todo.id}`,
      todoId: todo.id,
      ...(todo.moduleCode ? { moduleCode: todo.moduleCode } : {}),
      rank,
      due: todo.due,
      minutes: TODO_MINUTES,
    });
  }
  return out;
}

export function todayCandidates(modules: readonly TodayModule[], todos: readonly Todo[], today: IsoDate): TodayPick[] {
  const all = [...modules.flatMap((m) => chapterPicks(m, today)), ...todoPicks(todos, today)];
  return all.sort(
    (a, b) => a.rank - b.rank || compareIsoDate(a.due, b.due) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * Fills the day in order while time is left, after the rows already checked today (`done`: they are left out and their
 * minutes count as spent). Always one item when any time is left. A big chapter that would go far past the remaining time is
 * cut to it (`fit`); otherwise the last item may run a little over.
 */
export function fillToday(
  candidates: readonly TodayPick[],
  budget: number,
  done: readonly TodayPick[] = [],
): TodayPick[] {
  const checked = new Set(done.map((d) => d.id));
  const out: TodayPick[] = [];
  let sum = done.reduce((total, d) => total + d.minutes, 0);
  for (const candidate of candidates) {
    if (sum >= budget) break;
    if (checked.has(candidate.id)) continue;
    const open = budget - sum;
    const pick =
      candidate.kind === "chapter" && candidate.minutes > 60 && candidate.minutes > open + 15
        ? fit(candidate, open)
        : candidate;
    out.push(pick);
    sum += pick.minutes;
  }
  return out;
}

/** A big chapter row cut to the time left: as many of its sub-chapters as fit (at least one), else a part of at least half an hour. */
function fit(pick: ChapterPick, open: number): ChapterPick {
  const n = pick.parts.length;
  if (!n) return { ...pick, part: pick.part ?? pick.minutes, minutes: Math.max(30, round5(open)) };
  const count = Math.max(1, Math.floor((n * (open + 15)) / pick.minutes));
  if (count >= n) return pick;
  return {
    ...pick,
    parts: pick.parts.slice(0, count),
    to: pick.from + ((pick.to - pick.from) * count) / n,
    minutes: round5((pick.minutes * count) / n),
  };
}
