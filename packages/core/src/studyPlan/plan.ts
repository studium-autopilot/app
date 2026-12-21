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
}

export interface StudyPlan {
  weeks: StudyPlanWeek[];
  /** Due Sunday per chapter. */
  due: IsoDate[];
  total: number;
  /** Understood weight. */
  done: number;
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
    });
  }
  if (!weeks.length) weeks.push({ monday: end, capacity: 1, fullCapacity: 1, target: 0 });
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

function dueDates(weeks: readonly StudyPlanWeek[], weights: readonly number[]): IsoDate[] {
  let sum = 0;
  return weights.map((weight) => {
    sum += weight;
    const week = weeks.find((w) => w.target >= sum - EPS) ?? weeks[weeks.length - 1]!;
    return sundayOf(week.monday);
  });
}

export function plan(input: PlanInput): StudyPlan {
  const weeks = buildWeeks(input);
  const total = input.chapters.reduce((sum, c) => sum + c.weight, 0);
  const markers = markersOf(weeks, input.chapters, total);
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
  weeks.forEach((w, i) => (w.target = out[i]!));
  return {
    weeks,
    due: dueDates(
      weeks,
      input.chapters.map((c) => c.weight),
    ),
    total,
    done: input.chapters.reduce((sum, c) => sum + c.weight * Math.min(1, Math.max(0, c.share)), 0),
    currentWeek: current,
  };
}
