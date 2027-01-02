import { expect, it } from "vitest";
import type { ReviewEntry } from "./replay";
import { collectionStats } from "./stats";

const rating = (cardId: string, day: number, value: 1 | 3, n: number): ReviewEntry => ({
  eventId: `e:${cardId}:${day}:${n}`,
  cardId,
  t: day * 86_400_000 + n,
  day,
  rating: value,
  phaseBefore: "learning",
  intervalBefore: 0,
  intervalAfter: 0,
  durationMs: 1000,
});

it("counts a card once per day, however often it was answered", () => {
  const reviews = [rating("a", 100, 1, 1), rating("a", 100, 3, 2), rating("b", 100, 3, 3), rating("a", 99, 3, 4)];
  const cards = ["a", "b"].map((id) => ({ id, paused: false }));
  const stats = collectionStats(cards, new Map(), reviews, 100, 4);
  expect(stats.today).toMatchObject({ cards: 2, reviews: 3, correct: 2 });
  expect(stats.history.at(-2)).toMatchObject({ cards: 1, reviews: 1 });
});
