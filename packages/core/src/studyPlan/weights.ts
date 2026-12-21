/**
 * How much of the plan a chapter takes: its slide pages (missing pages count as the mean of the known ones); with no pages in the
 * whole module, its number of sub-chapters; otherwise every chapter the same. Times the "time per chapter" level, which only
 * applies when the student switched it on for the module: the past-exam relevance from the list.
 */
import type { TimeLevel } from "./types";

export const TIME_FACTOR: Readonly<Record<TimeLevel, number>> = { less: 0.5, normal: 1, more: 1.5 };

/** Relevance from past exams counts only when at least this many were evaluated. */
export const PAST_EXAMS_MIN = 5;

/** In at least three quarters of the past exams → more, in at most a quarter → less, else normal; null below the minimum. */
export function relevanceLevel(inPastExams: number | null, pastExams: number | null): TimeLevel | null {
  if (inPastExams === null || pastExams === null || pastExams < PAST_EXAMS_MIN) return null;
  const share = inPastExams / pastExams;
  return share >= 0.75 ? "more" : share <= 0.25 ? "less" : "normal";
}

export function timeLevel(
  chapter: { inPastExams: number | null },
  pastExams: number | null,
  enabled: boolean,
): TimeLevel {
  return (enabled && relevanceLevel(chapter.inPastExams, pastExams)) || "normal";
}

export interface WeightItem {
  pages: number | null;
  partCount: number;
}

export function baseWeights(items: readonly WeightItem[]): number[] {
  const byPages = items.some((item) => (item.pages ?? 0) > 0);
  const raw = items.map((item) => (byPages ? item.pages : item.partCount) ?? 0);
  const known = raw.filter((x) => x > 0);
  const mean = known.length ? known.reduce((sum, x) => sum + x, 0) / known.length : 1;
  return raw.map((x) => (x > 0 ? x : mean));
}

export function chapterWeights(items: readonly (WeightItem & { level: TimeLevel })[]): number[] {
  return baseWeights(items).map((weight, i) => weight * TIME_FACTOR[items[i]?.level ?? "normal"]);
}
