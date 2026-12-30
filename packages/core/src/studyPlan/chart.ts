/**
 * The semester at a glance (the plugin's "Semesterplan", rebuilt): one time axis from the first plan week to the end of the last
 * exam week, with
 * - per calendar week the work the plans put into it, in minutes, per module split into understood, open and overdue;
 * - per module a lane: its plan from start to "alles verstanden", where the student's progress stands on that plan, the stretch
 *   behind it up to today when the module is behind, the time for exam preparation, the exam and the interim tests;
 * - the overall share understood and the share the plans expect by today, each module weighted by its ECTS.
 * Positions are shares 0–1 of the axis; the app only draws. Numbers and dates only, no text.
 */
import type { ModuleCode } from "../moduleCode";
import { addDays, daysBetween, mondayOf, type IsoDate } from "../time/isoDate";
import type { StudyPlan } from "./plan";
import type { Break } from "./types";

const EPS = 1e-6;
/** A module whose ECTS aren't known counts like a common 5-ECTS module. */
const DEFAULT_ECTS = 5;

export interface ChartModule {
  moduleCode: ModuleCode;
  ects: number | null;
  plan: StudyPlan;
  /** Per chapter in list order. `late`: open work on it counts as overdue once its week is over (material there, lecture reached). */
  chapters: readonly { weight: number; minutes: number; share: number; late: boolean; known?: boolean }[];
  /** "Alles verstanden" by this day (after lecture alignment). */
  target: IsoDate;
  exam: IsoDate;
  interimTests: readonly IsoDate[];
  /** The module is behind its plan: its lane shows the stretch from its progress to today. */
  behind: boolean;
}

/** One module's part of a week, in minutes; `chapters`: indices of the chapters the plan works on in that week. */
export interface ChartLoad {
  moduleCode: ModuleCode;
  understood: number;
  open: number;
  overdue: number;
  chapters: number[];
}

export interface ChartWeek {
  monday: IsoDate;
  minutes: number;
  modules: ChartLoad[];
}

export interface ChartLane {
  moduleCode: ModuleCode;
  start: number;
  /** The day the plan reaches the understood weight: left of today the module is behind, right of it ahead. */
  progress: number;
  /** End of the overdue stretch that starts at `progress` (today, at most the target), or null. */
  overdueTo: number | null;
  target: number;
  exam: number;
  interimTests: number[];
  /** Shares of the module's weight: understood, and what the plan expects by today. */
  understood: number;
  expected: number;
  /** The module's share of the ECTS on the chart: how much it counts in the overall shares. */
  weight: number;
}

export interface SemesterChart {
  start: IsoDate;
  days: number;
  /** Every calendar week of the axis, each 7 / `days` wide. */
  weeks: ChartWeek[];
  maxMinutes: number;
  /** Index of today's week, -1 outside the axis. */
  currentWeek: number;
  today: number | null;
  /** The first of each month on the axis (the first month at 0 when two weeks of it are left); `month` 1–12. */
  months: { x: number; month: number }[];
  breaks: { from: number; to: number }[];
  lanes: ChartLane[];
  understood: number;
  expected: number;
}

/**
 * The understood weight the plan expects on `date`: what was known before it, last week's part and this week's, spread evenly over
 * its days. Counted as `plan.done` is, so the two compare also where known chapters stand between those to learn.
 */
export function expectedWeight(plan: StudyPlan, date: IsoDate): number {
  let before = 0;
  for (const week of plan.weeks) {
    const day = daysBetween(week.monday, date);
    if (day < 0) return plan.known + before;
    if (day < 7) return plan.known + before + ((week.learnt - before) * (day + 0.5)) / 7;
    before = week.learnt;
  }
  return plan.total;
}

/** The day (as days after the plan's first Monday) on which the plan has what the student learned since it began. */
function dayOfProgress(plan: StudyPlan): number {
  const learned = plan.done - plan.known;
  let before = 0;
  for (const [i, week] of plan.weeks.entries()) {
    if (week.learnt > before + EPS && week.learnt >= learned - EPS)
      return 7 * i + (7 * Math.max(0, learned - before)) / (week.learnt - before);
    before = week.learnt;
  }
  return 7 * plan.weeks.length;
}

/** Minutes of a module's work between two points of its cumulative weight, split into understood, open and overdue. */
function loadBetween(module: ChartModule, from: number, to: number, past: boolean): ChartLoad {
  const load: ChartLoad = { moduleCode: module.moduleCode, understood: 0, open: 0, overdue: 0, chapters: [] };
  let begin = 0;
  module.chapters.forEach((chapter, i) => {
    const end = begin + chapter.weight;
    const a = Math.max(from, begin);
    const b = Math.min(to, end);
    if (b > a + EPS && chapter.weight > EPS && !chapter.known) {
      const perWeight = chapter.minutes / chapter.weight;
      // Understanding fills a chapter from its start, as sub-chapters are ticked in order.
      const understoodEnd = begin + chapter.weight * Math.min(1, Math.max(0, chapter.share));
      const understood = Math.max(0, Math.min(b, understoodEnd) - a);
      const open = (b - a - understood) * perWeight;
      load.understood += understood * perWeight;
      if (past && chapter.late) load.overdue += open;
      else load.open += open;
      load.chapters.push(i);
    }
    begin = end;
  });
  return load;
}

export function semesterChart(
  modules: readonly ChartModule[],
  breaks: readonly Break[],
  today: IsoDate,
): SemesterChart | null {
  const planned = modules.filter((m) => m.plan.weeks.length && m.plan.total > EPS);
  if (!planned.length) return null;
  let start = planned[0]!.plan.weeks[0]!.monday;
  let end = addDays(mondayOf(planned[0]!.exam), 6);
  for (const m of planned) {
    if (m.plan.weeks[0]!.monday < start) start = m.plan.weeks[0]!.monday;
    for (const date of [m.exam, m.target]) if (addDays(mondayOf(date), 6) > end) end = addDays(mondayOf(date), 6);
  }
  const days = daysBetween(start, end) + 1;
  const x = (date: IsoDate, plus = 0) => Math.min(1, Math.max(0, (daysBetween(start, date) + plus) / days));
  const thisMonday = mondayOf(today);

  const weeks: ChartWeek[] = [];
  for (let monday = start; monday <= end; monday = addDays(monday, 7)) weeks.push({ monday, minutes: 0, modules: [] });
  const lanes = planned.map((m): ChartLane => {
    let before = m.plan.base;
    for (const week of m.plan.weeks) {
      const slot = weeks[daysBetween(start, week.monday) / 7];
      if (slot && week.target > before + EPS) {
        const load = loadBetween(m, before, week.target, week.monday < thisMonday);
        slot.modules.push(load);
        slot.minutes += load.understood + load.open + load.overdue;
      }
      before = Math.max(before, week.target);
    }
    const first = m.plan.weeks[0]!.monday;
    const target = x(m.target, 1);
    const progress = m.plan.done >= m.plan.total - EPS ? target : x(first, dayOfProgress(m.plan));
    const now = x(today, 0.5);
    return {
      moduleCode: m.moduleCode,
      start: x(first),
      progress,
      overdueTo: m.behind && now > progress + EPS ? Math.min(now, target) : null,
      target,
      exam: x(m.exam, 0.5),
      interimTests: [...new Set(m.interimTests)]
        .filter((d) => d >= start && d <= end)
        .sort()
        .map((d) => x(d, 0.5)),
      understood: m.plan.done / m.plan.total,
      expected: Math.min(1, expectedWeight(m.plan, today) / m.plan.total),
      weight: 0,
    };
  });

  const months: { x: number; month: number }[] = [];
  const nextFirst = (date: IsoDate): IsoDate => `${addDays(`${date.slice(0, 8)}01`, 32).slice(0, 8)}01`;
  let first = nextFirst(start);
  if (daysBetween(start, first) >= 14) months.push({ x: 0, month: Number(start.slice(5, 7)) });
  for (; first <= end; first = nextFirst(first)) months.push({ x: x(first), month: Number(first.slice(5, 7)) });

  const ects = planned.map((m) => m.ects ?? DEFAULT_ECTS);
  const sum = ects.reduce((a, b) => a + b, 0);
  lanes.forEach((lane, i) => (lane.weight = ects[i]! / sum));
  const weighted = (pick: (lane: ChartLane) => number) =>
    lanes.reduce((acc, lane) => acc + lane.weight * pick(lane), 0);
  return {
    start,
    days,
    weeks,
    maxMinutes: Math.max(0, ...weeks.map((w) => w.minutes)),
    currentWeek: today >= start && today <= end ? daysBetween(start, thisMonday) / 7 : -1,
    today: today >= start && today <= end ? x(today, 0.5) : null,
    months,
    breaks: breaks
      .filter((b) => b.from <= end && b.to >= start)
      .map((b) => ({ from: x(b.from < start ? start : b.from), to: x(b.to > end ? end : b.to, 1) })),
    lanes,
    understood: weighted((lane) => lane.understood),
    expected: weighted((lane) => lane.expected),
  };
}
