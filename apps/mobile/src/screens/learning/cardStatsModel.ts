import { addDays, type CollectionStats, type HistoryDay, type IsoDate } from "@studium-autopilot/core";
import type { MaturityKind } from "../../ui/tokens";
import { cardKinds, count, dayMonth, joinParts, minutes, percent, shortDate } from "../../ui/text";

/** Shade 0 (nothing) to 4 of a heatmap cell, by its share of the busiest day shown. */
export function heatLevel(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(4, Math.ceil((value / max) * 4));
}

/**
 * Which day of `history` (today last) a heatmap cell shows: columns are weeks Monday to Sunday, the last one this week; `weekday`
 * is today's (1 = Monday). Null for days after today and before the history.
 */
export function heatmapDay(weeks: number, weekday: number, length: number, column: number, row: number): number | null {
  const ago = (weeks - 1 - column) * 7 + (weekday - 1 - row);
  const index = length - 1 - ago;
  return ago < 0 || index < 0 ? null : index;
}

/** "heute", "morgen", "gestern", else "Mo 16.11.". */
function dayName(date: IsoDate, today: IsoDate): string {
  if (date === today) return "heute";
  if (date === addDays(today, 1)) return "morgen";
  if (date === addDays(today, -1)) return "gestern";
  return shortDate(date, today);
}

/** What one day of the history says: "Di 10.11.: 34 Karten · 88 % gewusst · 12 Min.". */
export function historyDayText(day: HistoryDay, date: IsoDate, today: IsoDate): string {
  if (!day.cards) return `${dayName(date, today)}: nichts gelernt`;
  return `${dayName(date, today)}: ${joinParts(count(day.cards, "Karte", "Karten"), `${percent(day.correct / day.reviews)} gewusst`, minutes(Math.max(1, day.ms / 60_000)))}`;
}

/**
 * The days the heatmap shows at a glance, named as the grid spans them (review o1 #13: "30 Tage" stood over 26 weeks):
 * "26 Wochen: 420 Karten an 18 Tagen". `days` the last days of the history, `label` their name.
 */
export function historySummary(history: readonly HistoryDay[], days: number, label: string): string {
  const shown = history.slice(-days);
  // Cards per day, added up: a card learned on three days is three.
  const cards = shown.reduce((n, d) => n + d.cards, 0);
  const active = shown.filter((d) => d.cards).length;
  return cards
    ? `${label}: ${count(cards, "Karte", "Karten")} an ${count(active, "Tag", "Tagen")}`
    : `${label}: nichts gelernt`;
}

/**
 * How many days of the forecast the "Fällig" bars show: up to the last day with cards, at least `least` days (a week; two across a
 * wide iPad, where a week's bars were slabs), at most the forecast, so the bars reach the chart's end (review o1 #13: ten days of
 * cards sat in the left third of 31; o2 #8: rounded up to whole weeks, nine days still left a third empty).
 */
export function forecastWindow(forecast: readonly number[], least = 7): number {
  let last = -1;
  forecast.forEach((n, i) => {
    if (n > 0) last = i;
  });
  return Math.min(forecast.length, Math.max(least, last + 1));
}

/** One day of the forecast (0 = today, with the overdue cards): "Mi 18.11.: 12 Karten". */
export function forecastDayText(forecast: readonly number[], index: number, today: IsoDate): string {
  return `${dayName(addDays(today, index), today)}: ${count(forecast[index] ?? 0, "Karte", "Karten")}`;
}

/**
 * The forecast's axis: today and the next weeks, each label in the chart's first four fifths (one further right would run out of
 * the chart).
 */
export function forecastAxis(length: number, today: IsoDate): { index: number; text: string }[] {
  return [0, 7, 14, 21, 28]
    .filter((i) => i <= length * 0.8)
    .map((index) => ({ index, text: index === 0 ? "heute" : dayMonth(addDays(today, index)) }));
}

export interface StatFigure {
  label: string;
  value: string;
  sub?: string;
}

/**
 * The figures over the charts: today, recall against the student's target, tomorrow and the week ahead, the days in a row. Only
 * those with something to say: no figure for "0" or "–" (a deck not yet learned shows none).
 */
export function statFigures(stats: CollectionStats, desiredRetention: number): StatFigure[] {
  const { today, retention, forecast } = stats;
  const week = forecast.slice(1, 8).reduce((n, x) => n + x, 0);
  const figures: (StatFigure | null)[] = [
    today.reviews
      ? { label: "heute", value: String(today.cards), sub: `${percent(today.correct / today.reviews)} gewusst` }
      : null,
    retention.total
      ? {
          label: "behalten",
          value: percent(retention.correct / retention.total),
          sub: `Ziel ${percent(desiredRetention)}`,
        }
      : null,
    week ? { label: "morgen fällig", value: String(forecast[1] ?? 0), sub: `7 Tage: ${week}` } : null,
    stats.streak ? { label: "Tage in Folge", value: String(stats.streak) } : null,
  ];
  return figures.filter((f): f is StatFigure => f !== null);
}

/** What today holds, in Anki's three counts. */
export interface DueCounts {
  new: number;
  learning: number;
  review: number;
}

/** Seconds per answer from the last 30 days of the history (8 without five answers, as the plugin), 3–60. */
function secondsPerCard(history: readonly HistoryDay[]): number {
  const month = history.slice(-30);
  const answers = month.reduce((n, d) => n + d.reviews, 0);
  if (answers < 5) return 8;
  return Math.min(60, Math.max(3, month.reduce((n, d) => n + d.ms, 0) / answers / 1000));
}

/** How long today's cards take, in whole minutes: a new card is answered at least once per learning step. 0 for nothing. */
export function sessionMinutes(due: DueCounts, history: readonly HistoryDay[], learningSteps: number): number {
  const answers = due.review + due.learning + due.new * Math.max(1, learningSteps);
  return answers ? Math.ceil((secondsPerCard(history) * answers) / 60) : 0;
}

/**
 * Karteikarten's head line under "Lernen": today's counts and how long they take ("6 fällig · 10 neu · etwa 9 Min."); with
 * nothing left, when the next cards come (`nextDayText`).
 */
export function todayLine(
  due: DueCounts,
  next: { date: IsoDate; count: number } | null,
  today: IsoDate,
  minutes: number,
): { done: boolean; text: string } {
  if (due.new + due.learning + due.review) {
    return { done: false, text: joinParts(cardKinds(due), minutes ? `etwa ${count(minutes, "Min.", "Min.")}` : null) };
  }
  return { done: true, text: nextDayText(next, today) };
}

/** When the next cards come, new ones among them: "morgen mit 12 Karten", "Do 19.11. mit 5 Karten", "frühestens in einer Woche". */
export function nextDayText(next: { date: IsoDate; count: number } | null, today: IsoDate): string {
  return next
    ? `${dayName(next.date, today)} mit ${count(next.count, "Karte", "Karten")}`
    : "frühestens in einer Woche";
}

/** The deck's cards by how well they sit, from new to learnt (`isLearnt`: stability of 21 days or more); suspended and paused apart. */
export function maturity(stats: CollectionStats): { kind: MaturityKind; label: string; value: number }[] {
  const { inventory } = stats;
  return [
    { kind: "new", label: "neu", value: inventory.new },
    { kind: "learning", label: "lernen", value: inventory.learning },
    { kind: "young", label: "jung", value: inventory.young },
    { kind: "mature", label: "gelernt", value: inventory.mature },
  ];
}

/** The cards outside the maturity bar: "2 ausgesetzt · 5 pausiert" ("schwierig" is the deck card's, next to Üben). */
export function asideText(stats: CollectionStats): string {
  return joinParts(
    stats.inventory.suspended ? `${stats.inventory.suspended} ausgesetzt` : null,
    stats.inventory.paused ? `${stats.inventory.paused} pausiert` : null,
  );
}
