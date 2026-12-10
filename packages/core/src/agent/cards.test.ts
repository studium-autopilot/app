import { describe, expect, it } from "vitest";
import { collectionStats, HISTORY_DAYS } from "../learning/stats";
import { newCardState, type CardState } from "../learning/cardState";
import type { ReviewEntry } from "../learning/replay";
import { toDayNumber } from "../time/isoDate";
import { agentDeckStats } from "./cards";
import { parseAgentSnapshot } from "./parse";

const TODAY = toDayNumber("2026-11-23");

const review = (cardId: string, daysAgo: number, rating: 1 | 3, phaseBefore: ReviewEntry["phaseBefore"] = "review"): ReviewEntry => ({
  eventId: `t:${cardId}:${daysAgo}`,
  cardId,
  t: 0,
  day: TODAY - daysAgo,
  rating,
  phaseBefore,
  intervalBefore: 5,
  intervalAfter: 6,
  durationMs: 4_000,
});

const reviewCard = (intervalDays: number, extra: Partial<CardState> = {}): CardState => ({
  ...newCardState(),
  phase: "review",
  intervalDays,
  dueDay: TODAY + 3,
  ...extra,
});

describe("agentDeckStats", () => {
  it("passes collectionStats' inventory, recall and leeches through and sums its last 7 and 30 learning days", () => {
    const states = new Map<string, CardState>([
      ["a", reviewCard(30, { stability: 30 })],
      ["b", reviewCard(4, { leech: true })],
      ["c", reviewCard(4, { suspended: true, leech: true })],
    ]);
    const reviews = [review("a", 0, 3), review("a", 6, 1), review("b", 7, 3), review("b", 29, 3), review("b", 30, 3), review("d", 2, 3, "new")];
    const stats = collectionStats([{ id: "a", paused: false }, { id: "b", paused: false }, { id: "c", paused: false }, { id: "d", paused: false }], states, reviews, TODAY, 4);
    expect(agentDeckStats(stats, TODAY)).toEqual({
      cards: { new: 1, learning: 0, young: 1, mature: 1, suspended: 1, paused: 0 },
      ratings: { days7: { total: 3, correct: 2 }, days30: { total: 5, correct: 4 } },
      recall: { total: 4, correct: 3 },
      leeches: 1,
      lastDay: "2026-11-23",
    });
  });

  it("dates the last learning day as the history counts back from today, and leaves it out without ratings in 26 weeks", () => {
    const states = new Map<string, CardState>();
    const at = (daysAgo: number) => collectionStats([{ id: "a", paused: false }], states, [review("a", daysAgo, 3)], TODAY, 4);
    expect(agentDeckStats(at(40), TODAY).lastDay).toBe("2026-10-14");
    expect(agentDeckStats(at(HISTORY_DAYS - 1), TODAY).lastDay).toBe("2026-05-26");
    expect(agentDeckStats(at(HISTORY_DAYS), TODAY)).not.toHaveProperty("lastDay");
  });
});

describe("a snapshot's decks", () => {
  const snapshot = (decks: unknown[]) => ({
    v: 1,
    builtAt: 0,
    today: "2026-11-23",
    profile: { programme: { id: "x", name: "x" }, studySemester: null, track: null },
    status: { lastRefreshAt: null, problem: null, uniLogin: "none" },
    modules: [],
    lessons: [],
    changes: [],
    dates: [],
    progress: { ects: { earned: 0, total: 0, blocks: [] }, grade: { current: null, groups: [], outlook: "none" }, orientation: null, areas: null, milestones: [] },
    todos: [],
    plan: null,
    cards: { due: { new: 0, review: 0, learning: 0 }, decks },
    documents: null,
  });
  const stats = { cards: { new: 1, learning: 0, young: 0, mature: 0, suspended: 0, paused: 0 }, ratings: { days7: { total: 0, correct: 0 }, days30: { total: 0, correct: 0 } }, recall: { total: 0, correct: 0 }, leeches: 0 };

  it("parse without statistics (an app before them), and with them", () => {
    expect(parseAgentSnapshot(snapshot([{ name: "Statistik", module: "S110", due: 2 }])).kind).toBe("ok");
    expect(parseAgentSnapshot(snapshot([{ name: "Makro", due: 0, paused: true, stats: { ...stats, lastDay: "2026-11-20" } }])).kind).toBe("ok");
  });

  it("name the first field of a deck's statistics that doesn't fit", () => {
    expect(parseAgentSnapshot(snapshot([{ name: "Makro", due: 0, stats: { ...stats, recall: { total: "3", correct: 1 } } }]))).toEqual({ kind: "invalid", path: "cards.decks.0.stats.recall.total" });
    expect(parseAgentSnapshot(snapshot([{ name: "Makro", due: 0, paused: false, stats }]))).toEqual({ kind: "invalid", path: "cards.decks.0.paused" });
    expect(parseAgentSnapshot(snapshot([{ name: "Makro", due: 0, stats: { ...stats, lastDay: "20.11.2026" } }]))).toEqual({ kind: "invalid", path: "cards.decks.0.stats.lastDay" });
  });
});
