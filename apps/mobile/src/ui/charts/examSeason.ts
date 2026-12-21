/**
 * Geometry and colours of Prüfungen's charts, as shares of their width so the Views can place by percent: the season timeline
 * (this month, or a few days before a period that began earlier, to a week after the last shown exam period: registration
 * windows, periods, exams, today) and each period's day
 * strip with its pins. The plugin's "Klausurzeit" drew the same; here it comes from core's `examOverview`, the single source.
 */
import {
  addDays,
  daysBetween,
  weekday,
  type Exam,
  type ExamOverview,
  type ExamPeriod,
  type IsoDate,
  type OverviewPeriod,
  type Registration,
} from "@studium-autopilot/core";
import { mix } from "../tokens/colour";
import { count } from "../text/format";
import type { Theme } from "../tokens/theme";

/**
 * open: still to write; past: written or ticked; passed: the module is passed; other: the module's other sitting; missed (the
 * season card only, `seasonMarkState`): its day has passed without the student registered for it and without a result.
 */
export type MarkState = "open" | "past" | "passed" | "other" | "missed";

export interface SeasonMark {
  exam: Exam;
  /** Centre of the exam's day. */
  at: number;
  state: MarkState;
}

export interface SeasonWindow {
  registration: Registration;
  from: number;
  to: number;
}

export interface SeasonPeriod {
  period: ExamPeriod;
  /** The period's own registration window, when a source has one. */
  registration: Registration | null;
  /** All the student's exams and interim tests in it, also those before the chart's first day: what its card lists. */
  exams: readonly Exam[];
  from: number;
  to: number;
}

export interface SeasonMonth {
  at: number;
  year: number;
  month: number;
  /** A hairline marks its first day. */
  line: boolean;
}

export interface ExamSeason {
  from: IsoDate;
  to: IsoDate;
  /**
   * The months with room for a label after them: each first day, and the card's first day when it lies inside a month (`line`
   * false: no hairline there, only the month's name).
   */
  months: readonly SeasonMonth[];
  /** Centre of today. */
  today: number;
  windows: readonly SeasonWindow[];
  periods: readonly SeasonPeriod[];
  marks: readonly SeasonMark[];
  /** The next exam to write (no interim test), for the countdown. */
  next: Exam | null;
}

/**
 * VoiceOver's name for the chart: "Prüfungszeit: 2 Prüfungsphasen, 1 Anmeldezeitraum"; the lanes' names after it count the exams
 * (a count of every mark beside them said "7 Prüfungstermine" next to "Haupttermin · 5 Prüfungen", review W5).
 */
export function seasonLabel(season: Pick<ExamSeason, "periods" | "windows">): string {
  return `Prüfungszeit: ${count(season.periods.length, "Prüfungsphase", "Prüfungsphasen")}, ${count(season.windows.length, "Anmeldezeitraum", "Anmeldezeiträume")}`;
}

/**
 * The colours of the exam charts. What sits side by side differs in brightness as well as hue (at least 3:1, tested in light
 * and dark), because red and green read alike to many: an exam is solid in the exam colour, an interim test a ring in the
 * teaching colour around the card's colour, the other sitting a hollow square in the exam colour (`markLook`), a written exam's
 * day in a period's strip the exam colour thinned (`other`), a registration window solid in the deadline colour over the faint
 * exam periods, which an edge in the exam's mark keeps visible on the card (the faint fill alone was 1.2:1).
 */
export interface ExamColours {
  window: string;
  /** A window that has closed: the neutral mark, so it stays a bar on the card and no longer asks for anything. */
  windowPast: string;
  period: string;
  /** The edge of an exam period's band and of its legend swatch: 3:1 on the card. */
  periodEdge: string;
  exam: string;
  /** A day number on an exam's cell. */
  onExam: string;
  interim: string;
  interimFill: string;
  /** A written exam's day in a period's strip: the exam colour thinned, 3:1 behind an exam to write. */
  other: string;
  /** Written or ticked. */
  past: string;
}

/** The exam colour thinned until it stands 3:1 behind an exam to write, in light and dark. */
const OTHER_SHARE = 0.3;

export function examColours(theme: Theme): ExamColours {
  const { colors, eventKinds } = theme;
  return {
    window: colors.warnBar,
    windowPast: theme.marks.neutral,
    period: theme.tint(eventKinds.exam, "soft", colors.card),
    periodEdge: theme.marks.exam,
    exam: eventKinds.exam,
    onExam: colors.card,
    interim: eventKinds.uni,
    interimFill: colors.card,
    other: mix(eventKinds.exam, colors.card, OTHER_SHARE),
    past: colors.faint,
  };
}

/** The timeline ends this many days after its last period, so the last exam's dot isn't on the edge. */
const TAIL_DAYS = 6;
/**
 * A period that began before this month starts the card this many days before its first day: drawn whole, with every exam its
 * name counts, its edge clear of the card's (review 06.12.: cut at the 1st it looked as if the Haupttermin began on 01.02., and
 * B180 on 30.01. was counted but not drawn).
 */
const LEAD_DAYS = 3;
/** A month label needs about this share of the width after its tick (a phone at a large text size). */
const LABEL_ROOM = 0.08;

export function markState(exam: Exam, today: IsoDate, other = false): MarkState {
  if (other) return "other";
  if (exam.done && (exam.moduleStatus === "passed" || exam.moduleStatus === "recognised")) return "passed";
  return exam.done || exam.date < today ? "past" : "open";
}

/**
 * A season mark's state: a past exam the student wasn't registered for is `missed`, never "geschrieben" (review X1: B180, which
 * its row calls "nicht angemeldet", stood as written). Written as the list says it: registered by the module's status, ticked or
 * done, or carrying a result there (`graded`, the list's results by event id: a failed exam is no longer "registered", but a
 * result needs a registration, review Y1); an interim test needs no registration.
 */
export function seasonMarkState(exam: Exam, today: IsoDate, graded: Graded): MarkState {
  const state = markState(exam, today);
  const sat = exam.done || exam.interimTest || exam.moduleStatus === "registered" || graded.has(exam.event.id);
  return state === "past" && !sat ? "missed" : state;
}

/** The event ids of the exams the list shows a result for (`examResults` on Prüfungen: passed, failed or recognised). */
export interface Graded {
  has(eventId: string): boolean;
}

/**
 * The season timeline; null when there is nothing ahead to draw (no period, exam or window). `graded` passes in the list's
 * results, so a mark never says less than the row beneath it.
 */
export function examSeason(
  overview: ExamOverview,
  today: IsoDate,
  graded: Graded = new Set<string>(),
): ExamSeason | null {
  const chosen = [...overview.outsidePeriods, ...overview.periods.flatMap((p) => p.exams)];
  const other = overview.periods.flatMap((p) => p.otherSitting);
  const ends = [
    ...overview.periods.map((p) => p.period.end),
    ...chosen.filter((e) => e.date >= today).map((e) => e.date),
    ...overview.windows.map((w) => w.until ?? w.from ?? w.event.start),
  ].filter((date) => date >= today);
  if (!ends.length) return null;
  const monthStart = `${today.slice(0, 8)}01`;
  const from = overview.periods
    .map((p) => addDays(p.period.start, -LEAD_DAYS))
    .reduce((a, b) => (b < a ? b : a), monthStart);
  const to = addDays(
    ends.reduce((a, b) => (a > b ? a : b)),
    TAIL_DAYS,
  );
  const days = daysBetween(from, to) + 1;
  const start = (date: IsoDate) => Math.max(0, Math.min(1, daysBetween(from, date) / days));
  const end = (date: IsoDate) => Math.max(0, Math.min(1, (daysBetween(from, date) + 1) / days));
  const centre = (date: IsoDate) => (daysBetween(from, date) + 0.5) / days;

  const months: SeasonMonth[] = [];
  for (
    let year = Number(from.slice(0, 4)), month = Number(from.slice(5, 7));
    ;
    month === 12 ? ((month = 1), year++) : month++
  ) {
    const first = `${year}-${String(month).padStart(2, "0")}-01`;
    if (first > to) break;
    const line = first >= from;
    const at = line ? start(first) : 0;
    if (at <= 1 - LABEL_ROOM) months.push({ at, year, month, line });
  }
  // The card's first month, begun before it, keeps its name only where it has room before the next month's.
  if (months[0] && !months[0].line && (months[1]?.at ?? 1) < LABEL_ROOM) months.shift();

  const windows = overview.windows.map((registration): SeasonWindow => ({
    registration,
    from: start(registration.from ?? registration.until ?? registration.event.start),
    to: end(registration.until ?? registration.from ?? registration.event.start),
  }));
  const inRange = (exam: Exam) => exam.date >= from && exam.date <= to;
  // The other sitting first, so a hollow ring never covers an exam to write on the same day.
  const marks = [
    ...other.filter(inRange).map((exam) => ({ exam, at: centre(exam.date), state: "other" as const })),
    ...chosen
      .filter(inRange)
      .map((exam) => ({ exam, at: centre(exam.date), state: seasonMarkState(exam, today, graded) })),
  ];
  const next =
    chosen
      .filter((e) => e.open && !e.interimTest)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0] ?? null;
  return {
    from,
    to,
    months,
    today: centre(today),
    windows,
    periods: overview.periods.map(({ period, registration, exams }) => ({
      period,
      registration,
      exams,
      from: start(period.start),
      to: end(period.end),
    })),
    marks,
    next,
  };
}

export interface StripDay {
  date: IsoDate;
  weekend: boolean;
  today: boolean;
  past: boolean;
  /** What the day holds: an exam in the chosen sitting wins over an interim test, which wins over the other sitting. */
  mark: "exam" | "interim" | "other" | null;
}

export interface StripPin {
  exam: Exam;
  /** Day of the period, 0 = its first. */
  index: number;
  state: MarkState;
}

export interface PeriodStrip {
  days: readonly StripDay[];
  /** By day; on one day the chosen sitting first. */
  pins: readonly StripPin[];
}

/** One cell per day of an exam period, and a pin for each exam on it. */
export function periodStrip(entry: OverviewPeriod, today: IsoDate): PeriodStrip {
  return dayStrip(entry.period.start, entry.period.end, entry.exams, entry.otherSitting, today);
}

/** One cell per day from `start` to `end`, and a pin for each exam on them (Heute in the exam season: today to the last exam). */
export function dayStrip(
  start: IsoDate,
  end: IsoDate,
  exams: readonly Exam[],
  otherSitting: readonly Exam[],
  today: IsoDate,
): PeriodStrip {
  const pins = [
    ...exams.map((exam) => ({ exam, index: daysBetween(start, exam.date), state: markState(exam, today) })),
    ...otherSitting.map((exam) => ({ exam, index: daysBetween(start, exam.date), state: "other" as const })),
  ].sort((a, b) => a.index - b.index || Number(a.state === "other") - Number(b.state === "other"));
  const days: StripDay[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const on = pins.filter((pin) => pin.exam.date === date);
    const mark = on.some((p) => p.state !== "other" && !p.exam.interimTest)
      ? "exam"
      : on.some((p) => p.state !== "other")
        ? "interim"
        : on.length
          ? "other"
          : null;
    days.push({ date, weekend: weekday(date) >= 6, today: date === today, past: date < today, mark });
  }
  return { days, pins };
}

/** Where a strip's months begin: its first day and every first of a month after it, by day index (1 = January). */
export function monthStarts(days: readonly StripDay[]): { index: number; month: number }[] {
  return days.flatMap((day, index) =>
    index === 0 || day.date.endsWith("-01") ? [{ index, month: Number(day.date.slice(5, 7)) }] : [],
  );
}

/**
 * Rows for labels that may not overlap: each label (its left edge, in order) goes into the first row whose last label ends at
 * least `gap` before it. Row 0 sits next to the strip.
 */
export function pinRows(lefts: readonly number[], labelWidth: number, gap: number): number[] {
  const rowEnds: number[] = [];
  return lefts.map((left) => {
    let row = rowEnds.findIndex((rowEnd) => rowEnd + gap <= left);
    if (row < 0) row = rowEnds.push(0) - 1;
    rowEnds[row] = left + labelWidth;
    return row;
  });
}

/**
 * Where a day strip's pins go when the strip is `width` points wide (`days` cells, `gaps.cell` apart): each centred over its day
 * and kept inside the strip, stacked in rows (`pinRows`) so none overlap; `tops` from the top of the pins' area, so the row next
 * to the strip lies lowest. At width 0 nothing has a place.
 */
export function pinPlaces(
  days: number,
  indices: readonly number[],
  width: number,
  pin: { width: number; height: number },
  gaps: { cell: number; pin: number },
): { cell: number; centre: (index: number) => number; lefts: number[]; tops: number[]; rows: number } {
  const cell = days && width > 0 ? (width - (days - 1) * gaps.cell) / days : 0;
  const centre = (index: number) => index * (cell + gaps.cell) + cell / 2;
  if (!cell) return { cell, centre, lefts: [], tops: [], rows: 0 };
  const lefts = indices.map((index) => Math.max(0, Math.min(width - pin.width, centre(index) - pin.width / 2)));
  const rows = pinRows(lefts, pin.width, gaps.pin);
  const count = rows.length ? Math.max(...rows) + 1 : 0;
  return { cell, centre, lefts, tops: rows.map((row) => (count - 1 - row) * pin.height), rows: count };
}
