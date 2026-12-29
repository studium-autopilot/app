/**
 * The weekly plan of one module: by the end of each week, how much of the chapter weight should be understood, and when each
 * chapter is due (the Sunday of the week the plan reaches it).
 *
 * Pacing: the same effort per unit of capacity, as far as deadlines allow. From the current position the plan takes the marker
 * (an interim-test deadline or the target) that needs the highest pace, spreads the work up to it in proportion to capacity, and
 * continues from there.
 *
 * Past weeks are fixed: weeks before the current one are computed with their own "less time" factors and full capacity from
 * the current week on; the current week with its factor and full capacity after it; the rest with every factor. So a factor
 * set for this or a later week never moves work into weeks that are over, even when this is the last week.
 *
 * Chapters the student already knew when the plan began (`known`) take no time from it: only the others are spread, and the
 * weekly targets are then read on the whole list again. Spread with the rest, five known chapters of twelve left the first weeks
 * empty and crammed the other seven behind them.
 */
import { addDays, mondayOf, type IsoDate } from "../time/isoDate";
import { weekCapacity } from "./capacity";
import type { Break, WeekFactors } from "./types";

const EPS = 1e-6;

export interface PlanChapter {
  weight: number;
  /** Understood share, 0–1. */
  share: number;
  /** Understood by this day at the latest (e.g. the Sunday before an interim test's week). */
  deadline: IsoDate | null;
  /** Understood before the plan began: no work of it. */
  known?: boolean;
}

export interface PlanInput {
  chapters: readonly PlanChapter[];
  start: IsoDate;
  /** Everything understood by the end of this day's week. */
  target: IsoDate;
  today: IsoDate;
  breaks: readonly Break[];
  daysOff: readonly IsoDate[];
  factors?: WeekFactors;
}

export interface StudyPlanWeek {
  monday: IsoDate;
  /** Capacity with the student's factor for the week. */
  capacity: number;
  fullCapacity: number;
  /** Cumulative chapter weight that should be understood by this week's Sunday. */
  target: number;
  /** The same over the chapters to learn alone, without those known before the plan. */
  learnt: number;
}

export interface StudyPlan {
  weeks: StudyPlanWeek[];
  /** Due Sunday per chapter; for a known one the Sunday before the plan's first week. */
  due: IsoDate[];
  /** The weight the plan begins from: the known chapters ahead of the first one to learn. */
  base: number;
  total: number;
  /** Understood weight. */
  done: number;
  /** The part of `done` known before the plan began, wherever in the list it stands. */
  known: number;
  /** Index of today's week; -1 before the plan, weeks.length after it. */
  currentWeek: number;
}

interface Marker {
  week: number;
  sum: number;
}

/** Index of the week containing `date`; -1 before the first week, weeks.length after the last. */
export function weekIndex(weeks: readonly { monday: IsoDate }[], date: IsoDate): number {
  const monday = mondayOf(date);
  if (!weeks.length || monday < weeks[0]!.monday) return -1;
  if (monday > weeks[weeks.length - 1]!.monday) return weeks.length;
  return weeks.findIndex((w) => w.monday === monday);
}

const sundayOf = (monday: IsoDate) => addDays(monday, 6);

function buildWeeks(input: PlanInput): StudyPlanWeek[] {
  const factors = input.factors ?? {};
  const end = mondayOf(input.target);
  const weeks: StudyPlanWeek[] = [];
  for (let monday = mondayOf(input.start); monday <= end; monday = addDays(monday, 7)) {
    weeks.push({
      monday,
      capacity: weekCapacity(monday, input.breaks, input.daysOff, factors[monday] ?? 1),
      fullCapacity: weekCapacity(monday, input.breaks, input.daysOff),
      target: 0,
      learnt: 0,
    });
  }
  if (!weeks.length) weeks.push({ monday: end, capacity: 1, fullCapacity: 1, target: 0, learnt: 0 });
  return weeks;
}

/** The week whose Sunday is the last one on or before the deadline (clamped to the plan). */
function deadlineWeek(weeks: readonly StudyPlanWeek[], deadline: IsoDate): number {
  let i = weeks.length - 1;
  while (i > 0 && sundayOf(weeks[i]!.monday) > deadline) i--;
  return i;
}

function markersOf(weeks: readonly StudyPlanWeek[], chapters: readonly PlanChapter[], total: number): Marker[] {
  const markers: Marker[] = [];
  let sum = 0;
  for (const chapter of chapters) {
    sum += chapter.weight;
    if (chapter.deadline) markers.push({ week: deadlineWeek(weeks, chapter.deadline), sum });
  }
  markers.push({ week: weeks.length - 1, sum: total });
  return markers;
}

/** Fills `out` for the weeks after `from`, starting at cumulative `start`, with capacity per week from `capacity`. */
function distribute(
  weeks: readonly StudyPlanWeek[],
  markers: readonly Marker[],
  capacity: (week: StudyPlanWeek, index: number) => number,
  from: number,
  start: number,
  out: number[],
): void {
  const last = weeks.length - 1;
  // A marker also has to hold everything an earlier or same-week marker requires (matters when a deadline week has no time).
  const required = markers.map((m) => ({
    week: m.week,
    sum: Math.max(...markers.filter((x) => x.week <= m.week).map((x) => x.sum)),
  }));
  // When none of the weeks still to fill has any time, each counts the same (a plan with an end beats no plan).
  const none = weeks.every((week, i) => i <= from || capacity(week, i) <= EPS);
  const cumulative = [0];
  weeks.forEach((week, i) => cumulative.push(cumulative[i]! + (none && i > from ? 1 : capacity(week, i))));
  let w0 = from;
  let c0 = start;
  while (w0 < last) {
    let best: { week: number; pace: number; sum: number; span: number } | null = null;
    for (const m of required) {
      if (m.week <= w0) continue;
      const span = cumulative[m.week + 1]! - cumulative[w0 + 1]!;
      const pace = span > EPS ? (m.sum - c0) / span : m.sum > c0 + EPS ? Infinity : 0;
      if (!best || pace > best.pace + EPS || (Math.abs(pace - best.pace) <= EPS && m.week > best.week)) {
        best = { week: m.week, pace, sum: Math.max(m.sum, c0), span };
      }
    }
    if (!best) return;
    for (let i = w0 + 1; i <= best.week; i++) {
      out[i] =
        best.span > EPS ? c0 + ((best.sum - c0) * (cumulative[i + 1]! - cumulative[w0 + 1]!)) / best.span : best.sum;
    }
    w0 = best.week;
    c0 = best.sum;
  }
}

/** A sum over the chapters to learn as a place on the whole list: past every known chapter in front of the next one to learn. */
function onWholeList(chapters: readonly PlanChapter[], reached: number): number {
  let rest = 0;
  let whole = 0;
  for (const chapter of chapters) {
    if (!chapter.known) {
      if (rest + chapter.weight > reached + EPS) return whole + Math.max(0, reached - rest);
      rest += chapter.weight;
    }
    whole += chapter.weight;
  }
  return whole;
}

function dueDates(weeks: readonly StudyPlanWeek[], chapters: readonly PlanChapter[]): IsoDate[] {
  let sum = 0;
  return chapters.map((chapter) => {
    sum += chapter.weight;
    if (chapter.known) return addDays(weeks[0]!.monday, -1);
    const week = weeks.find((w) => w.target >= sum - EPS) ?? weeks[weeks.length - 1]!;
    return sundayOf(week.monday);
  });
}

export function plan(input: PlanInput): StudyPlan {
  const weeks = buildWeeks(input);
  const total = input.chapters.reduce((sum, c) => sum + c.weight, 0);
  const toLearn = input.chapters.filter((c) => !c.known);
  const markers = markersOf(
    weeks,
    toLearn,
    toLearn.reduce((sum, c) => sum + c.weight, 0),
  );
  const last = weeks.length - 1;
  const current = weekIndex(weeks, input.today);
  const out = weeks.map(() => 0);
  const own = (w: StudyPlanWeek) => w.capacity;
  if (current > last) {
    distribute(weeks, markers, own, -1, 0, out);
  } else {
    if (current > 0) distribute(weeks, markers, (w, i) => (i < current ? w.capacity : w.fullCapacity), -1, 0, out);
    if (current >= 0) {
      const before = current > 0 ? out[current - 1]! : 0;
      distribute(weeks, markers, (w, i) => (i <= current ? w.capacity : w.fullCapacity), current - 1, before, out);
    }
    if (current < last) distribute(weeks, markers, own, current, current >= 0 ? out[current]! : 0, out);
  }
  weeks.forEach((w, i) => {
    w.learnt = out[i]!;
    w.target = onWholeList(input.chapters, out[i]!);
  });
  return {
    weeks,
    due: dueDates(weeks, input.chapters),
    base: onWholeList(input.chapters, 0),
    total,
    done: input.chapters.reduce((sum, c) => sum + c.weight * Math.min(1, Math.max(0, c.share)), 0),
    known: input.chapters.reduce((sum, c) => sum + (c.known ? c.weight : 0), 0),
    currentWeek: current,
  };
}
