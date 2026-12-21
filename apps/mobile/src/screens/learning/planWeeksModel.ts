import type { IsoDate, ModuleCode, SemesterChart } from "@studium-autopilot/core";

/**
 * The weeks Lernplan's "Stunden je Woche" draws: from this week (or the plan's first, before it begins) to the last exam week,
 * each with the hours the plans put into it (understood and still open) and the overdue work to catch up. Past weeks aren't
 * drawn: what they left open is the catch-up here and "überfällig" in the module rows.
 */
export interface BarWeek {
  monday: IsoDate;
  /** Minutes the plans put into this week, of them understood already and still open. */
  planned: number;
  understood: number;
  open: number;
  /** Overdue minutes spread over this and the next weeks, as Lernplan's head says it ("4 Kapitel mehr je Woche bis So 29.11."). */
  catchUp: number;
  /** Modules whose exam is in this week, and whose interim tests are. */
  exams: ModuleCode[];
  tests: ModuleCode[];
}

export interface PlanWeeks {
  /** Index in the chart's weeks of the first one drawn. */
  from: number;
  weeks: BarWeek[];
  /** This week's index among `weeks`, -1 before the plan begins. */
  current: number;
  maxMinutes: number;
  /** Breaks and month starts in week units from the first drawn week's Monday. */
  breaks: { from: number; to: number }[];
  months: { at: number; month: number }[];
  /** The weeks at the end without planned work, two or more: what is left is exam preparation. */
  preparation: { from: number; to: number } | null;
}

/** The modules as far as the catch-up needs them: how many of their chapters are overdue (`chapterCounts`). */
export type OverdueModule = { moduleCode: ModuleCode; overdue: number };

/** Over how many weeks the overdue chapters are caught up: up to two this week, more over this and the next two (the plugin's rule). */
export function catchUpWeeks(behind: number): number {
  return behind <= 2 ? 1 : 3;
}

/** Null once the last exam week is over. */
export function planWeeks(chart: SemesterChart, modules: readonly OverdueModule[], today: IsoDate): PlanWeeks | null {
  const from = chart.currentWeek >= 0 ? chart.currentWeek : today < chart.start ? 0 : -1;
  if (from < 0 || !chart.weeks.length) return null;
  const late = new Set(modules.filter((m) => m.overdue > 0).map((m) => m.moduleCode));
  const overdue = chart.weeks
    .slice(0, Math.max(0, chart.currentWeek))
    .reduce(
      (sum, week) => sum + week.modules.reduce((n, load) => n + (late.has(load.moduleCode) ? load.overdue : 0), 0),
      0,
    );
  const chapters = modules.reduce((n, m) => n + m.overdue, 0);
  const shown = chart.weeks.slice(from);
  const spread = Math.min(shown.length, catchUpWeeks(chapters));
  const unit = chart.days / 7;
  const weekOf = (x: number) => Math.min(chart.weeks.length - 1, Math.floor(x * unit + 1e-9)) - from;
  const weeks: BarWeek[] = shown.map((week, i) => ({
    monday: week.monday,
    planned: week.minutes,
    understood: week.modules.reduce((n, load) => n + load.understood, 0),
    // A past week's late work is the catch-up; from this week on nothing is overdue yet.
    open: week.modules.reduce((n, load) => n + load.open + load.overdue, 0),
    catchUp: chart.currentWeek >= 0 && i < spread && overdue >= 1 ? overdue / spread : 0,
    exams: [],
    tests: [],
  }));
  for (const lane of chart.lanes) {
    const exam = weeks[weekOf(lane.exam)];
    if (exam) exam.exams.push(lane.moduleCode);
    for (const x of lane.interimTests) {
      const test = weeks[weekOf(x)];
      if (test && !test.tests.includes(lane.moduleCode)) test.tests.push(lane.moduleCode);
    }
  }
  const last = weeks.reduce((at, week, i) => (week.planned + week.catchUp >= 1 ? i : at), -1);
  return {
    from,
    weeks,
    current: chart.currentWeek >= 0 ? 0 : -1,
    maxMinutes: Math.max(0, ...weeks.map((w) => w.planned + w.catchUp)),
    breaks: chart.breaks
      .map((b) => ({ from: Math.max(0, b.from * unit - from), to: b.to * unit - from }))
      .filter((b) => b.to > b.from + 1e-6),
    // From half a week on: the first week's place under the axis is "diese Woche".
    months: chart.months.map((m) => ({ at: m.x * unit - from, month: m.month })).filter((m) => m.at >= 0.5),
    preparation: weeks.length - 1 - last >= 2 ? { from: last + 1, to: weeks.length } : null,
  };
}

/**
 * The gridlines of the hours: two or three steps of whole hours, the top one at or above the busiest week. Only the top
 * line names the unit ("12 Std."); the others stand for themselves ("4", "8").
 */
export function hourTicks(maxMinutes: number): { hours: number; ticks: { hours: number; label: string }[] } {
  const peak = Math.max(1, Math.ceil(maxMinutes / 60 - 1e-6));
  const step = peak <= 3 ? 1 : peak <= 6 ? 2 : peak <= 12 ? 4 : peak <= 15 ? 5 : 10;
  const hours = Math.ceil(peak / step) * step;
  const ticks = [];
  for (let h = step; h <= hours; h += step) ticks.push({ hours: h, label: h === hours ? `${h} Std.` : String(h) });
  return { hours, ticks };
}

/**
 * Places the exam and interim-test chips under the weeks: each chip is `chip` points wide, centred on its week (`unit` points
 * wide) but kept inside the `width` of the weeks, and takes the first row where it doesn't touch the chip before it. In week
 * order, so a row reads left to right.
 */
export function chipRows(
  weeks: readonly number[],
  unit: number,
  chip: number,
  width: number,
  gap = 3,
): { left: number; row: number }[] {
  const ends: number[] = [];
  const order = weeks.map((week, i) => ({ week, i })).sort((a, b) => a.week - b.week || a.i - b.i);
  const placed = weeks.map(() => ({ left: 0, row: 0 }));
  for (const { week, i } of order) {
    const left = Math.max(0, Math.min(width - chip, (week + 0.5) * unit - chip / 2));
    let row = ends.findIndex((end) => end + gap <= left);
    if (row < 0) row = ends.push(0) - 1;
    ends[row] = left + chip;
    placed[i] = { left, row };
  }
  return placed;
}

/**
 * Places the exam and interim-test marks under weeks too narrow for a chip (a phone): each a dot centred on its week (`dot`
 * points) with its module's code beside it (`widths`: the dot, the space and the code), to the dot's right, or to its left where
 * the code would run past the weeks' right end (review o4 #8: unlabelled dots). Each takes the first row where it doesn't touch
 * the mark before it, in the order they stand.
 */
export function markRows(
  weeks: readonly number[],
  widths: readonly number[],
  unit: number,
  width: number,
  dot = 8,
  gap = 4,
): { left: number; row: number; flipped: boolean }[] {
  const placed = weeks.map((week, i) => {
    const centre = (week + 0.5) * unit;
    const w = widths[i] ?? dot;
    const flipped = centre - dot / 2 + w > width && centre + dot / 2 - w >= 0;
    return { left: Math.max(0, flipped ? centre + dot / 2 - w : centre - dot / 2), row: 0, flipped, w };
  });
  const ends: number[] = [];
  for (const mark of [...placed].sort((a, b) => a.left - b.left)) {
    let row = ends.findIndex((end) => end + gap <= mark.left);
    if (row < 0) row = ends.push(0) - 1;
    ends[row] = mark.left + mark.w;
    mark.row = row;
  }
  return placed.map(({ left, row, flipped }) => ({ left, row, flipped }));
}

/** Widths of the axis's names for this week at the default text size, in points. */
const NOW_WIDTH = { "diese Woche": 72, jetzt: 30 } as const;

/**
 * What names this week under the axis: "diese Woche" where it ends a little before the first month's name (`firstMonth`, its
 * left edge in points), else the shorter "jetzt" (a week, not a day), else nothing; every month keeps its name (review o4 #8: a
 * phone's "Dez" gave way to "diese Woche"). `grow`: the text size's factor.
 */
export function axisNow(firstMonth: number | null, grow: number, space = 8): keyof typeof NOW_WIDTH | null {
  const fits = (label: keyof typeof NOW_WIDTH) => firstMonth === null || NOW_WIDTH[label] * grow + space <= firstMonth;
  return fits("diese Woche") ? "diese Woche" : fits("jetzt") ? "jetzt" : null;
}

/**
 * The longest stretch of `span` (in week units) that no break crosses, where "Prüfungsvorbereitung" stands: its bracket ran
 * through "Pause" where the break lies in the weeks of exam preparation (review of round O5). Null when breaks cover it all.
 */
export function freeStretch(
  span: { from: number; to: number },
  breaks: readonly { from: number; to: number }[],
): { from: number; to: number } | null {
  let best: { from: number; to: number } | null = null;
  let from = span.from;
  for (const b of [...breaks].sort((x, y) => x.from - y.from)) {
    if (b.to <= from || b.from >= span.to) continue;
    if (b.from > from && (!best || b.from - from > best.to - best.from)) best = { from, to: b.from };
    from = Math.max(from, b.to);
  }
  if (from < span.to && (!best || span.to - from > best.to - best.from)) best = { from, to: span.to };
  return best;
}
