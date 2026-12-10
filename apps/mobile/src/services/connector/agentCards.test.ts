/**
 * Each deck's statistics in the agent snapshot are the numbers its statistics screen shows: an invented collection goes through
 * the app's own learning view, and every field is compared with `learning.stats(deckId)`, the `collectionStats` the screen reads.
 * The collection has a paused deck, a leech, a deck without module, ratings over more than 30 days (across the end of summer
 * time) and ratings on both sides of 04:00 Berlin time, where a learning day starts.
 */
import { describe, expect, it } from "vitest";
import {
  addDays,
  berlinToUtc,
  fromDayNumber,
  learningDay,
  type AgentDeck,
  type CollectionStats,
  type Deck,
  type HistoryDay,
  type LearningEvent,
  NO_EXTRA,
  type Rating,
  replay,
} from "@studium-autopilot/core";
import type { StoredNote } from "../../data/learningRepo";
import { statFigures } from "../../screens/learning/cardStatsModel";
import { createLearningView } from "../learningView";
import { agentCards } from "./agentInput";

const TODAY = "2026-11-23";
const NOW = berlinToUtc(TODAY, 10 * 60);
/** Berlin wall time `days` back at `clock` ("03:30"). */
const at = (days: number, clock = "12:00") => {
  const [hours, minutes] = clock.split(":").map(Number) as [number, number];
  return berlinToUtc(addDays(TODAY, -days), hours * 60 + minutes);
};

const SENTINEL_FRONT = "Sentinel-Vorderseite 7f3a";
const SENTINEL_BACK = "Sentinel-Rückseite 9c1e";

const decks: Deck[] = [
  { id: "deck-stat", moduleCode: "S110", title: "Statistik", paused: false },
  { id: "deck-makro", moduleCode: "B110", title: "Makro", paused: true },
  { id: "deck-vok", moduleCode: null, title: "Vokabeln Englisch", paused: false },
];

const note = (id: string, deckId: string, position: number, front = `Frage ${id}`, back = `Antwort ${id}`): StoredNote => ({
  id,
  deckId,
  kind: "basic",
  front,
  back,
  chapter: null,
  position,
  sourceKey: null,
});

const notes: StoredNote[] = [
  ...["ks00001", "ks00002", "ks00003", "ks00004", "ks00005", "ks00006", "ks00007", "ks00008", "ks00009"].map((id, i) => note(id, "deck-stat", i)),
  note("km00001", "deck-makro", 0),
  note("km00002", "deck-makro", 1),
  note("kv00001", "deck-vok", 0),
  note("kv00002", "deck-vok", 1),
  note("kv00003", "deck-vok", 2, SENTINEL_FRONT, SENTINEL_BACK),
  note("kv00004", "deck-vok", 3),
];

const events: LearningEvent[] = [];
const push = (body: { kind: "rate"; cardId: string; rating: Rating } | { kind: "suspend"; cardId: string }, t: number) => {
  const seq = events.length + 1;
  const header = { id: `test:${seq}`, device: "test", seq, t };
  events.push(body.kind === "rate" ? { ...header, ...body, durationMs: 8_000 } : { ...header, ...body });
};
const rate = (cardId: string, t: number, rating: Rating) => push({ kind: "rate", cardId, rating }, t);

// Statistik: today after and before 04:00 (today and yesterday's learning day), the edges of 7 and 30 days, a rating before the
// clocks went back on 25 October, and a review card rated right and then wrong within 30 days.
rate("ks00001", at(0, "04:30"), 3);
rate("ks00002", at(0, "03:30"), 3);
rate("ks00003", at(6), 1);
rate("ks00004", at(7), 3);
rate("ks00005", at(29), 3);
rate("ks00006", at(30), 3);
rate("ks00007", at(45), 3);
rate("ks00008", at(60), 4);
rate("ks00008", at(20), 3);
rate("ks00008", at(10), 1);
// Makro, paused: learned three days ago.
rate("km00001", at(3), 3);
// Vokabeln: a card forgotten eight times (a leech at the default threshold of 8), a suspended card, and the last rating at 03:30
// today, which belongs to yesterday's learning day.
rate("kv00001", at(100), 4);
for (let k = 0; k < 8; k++) {
  rate("kv00001", at(90 - 10 * k), 1);
  rate("kv00001", at(90 - 10 * k, "12:15"), 3);
}
push({ kind: "suspend", cardId: "kv00002" }, at(5));
rate("kv00003", at(0, "03:30"), 3);

function learningSnapshot() {
  const { states, reviews } = replay(events);
  const view = createLearningView({ now: () => NOW });
  return view.snapshot({ decks, notes, states, reviews, extraNew: { ...NO_EXTRA, day: 0 }, options: [] });
}

const sum = (days: readonly HistoryDay[]) => ({ total: days.reduce((n, d) => n + d.reviews, 0), correct: days.reduce((n, d) => n + d.correct, 0) });

/** The day the screen's heatmap names for the newest day with ratings (`CardStats`: today at the end of the history). */
function lastLearned(stats: CollectionStats): string | undefined {
  const index = stats.history.map((day) => day.reviews > 0).lastIndexOf(true);
  return index < 0 ? undefined : addDays(fromDayNumber(learningDay(NOW, 4)), index - (stats.history.length - 1));
}

const byName = (name: string) => (agentCards(learningSnapshot(), NOW, true)?.decks ?? []).find((deck) => deck.name === name) as AgentDeck;

describe("each deck's statistics in the agent snapshot", () => {
  it("are the numbers its statistics screen shows, from the same collectionStats, for every deck and field", () => {
    const learning = learningSnapshot();
    const cards = agentCards(learning, NOW, true);
    expect(cards?.decks.map((deck) => deck.name)).toEqual(["Statistik", "Makro", "Vokabeln Englisch"]);
    for (const row of learning.decks) {
      const deck = cards?.decks.find((candidate) => candidate.name === row.deck.title);
      const stats = learning.stats(row.deck.id);
      expect(deck?.stats, row.deck.title).toEqual({
        cards: stats.inventory,
        ratings: { days7: sum(stats.history.slice(-7)), days30: sum(stats.history.slice(-30)) },
        recall: { total: stats.retention.total, correct: stats.retention.correct },
        leeches: stats.leeches,
        ...(lastLearned(stats) ? { lastDay: lastLearned(stats) } : {}),
      });
      expect(deck?.due, row.deck.title).toBe(row.newCount + row.dueCount + row.learningCount);
      expect(deck?.module, row.deck.title).toBe(row.deck.moduleCode ?? undefined);
      expect(deck?.paused, row.deck.title).toBe(row.deck.paused ? true : undefined);
      // The screen's "behalten" figure is the same recall.
      const kept = statFigures(stats, 0.9).find((figure) => figure.label === "behalten");
      if (deck?.stats?.recall.total) expect(kept?.value).toBe(`${Math.round((100 * deck.stats.recall.correct) / deck.stats.recall.total)} %`);
      else expect(kept).toBeUndefined();
    }
  });

  it("count 7 and 30 learning days from 04:00 Berlin time, today's included, and the reviews among them for recall", () => {
    const stat = byName("Statistik").stats;
    expect(stat?.ratings).toEqual({ days7: { total: 3, correct: 2 }, days30: { total: 7, correct: 5 } });
    expect(stat?.recall).toEqual({ total: 2, correct: 1 });
    expect(stat?.lastDay).toBe(TODAY);
    expect(stat?.cards).toMatchObject({ new: 1, paused: 0, suspended: 0 });
    // Its only rating today was at 03:30, so the last learning day is yesterday.
    expect(byName("Vokabeln Englisch").stats?.lastDay).toBe("2026-11-22");
  });

  it("list a paused deck with its cards as paused and nothing for today, a leech, and a deck without module", () => {
    const makro = byName("Makro");
    expect(makro).toMatchObject({ module: "B110", paused: true, due: 0 });
    expect(makro.stats?.cards).toEqual({ new: 0, learning: 0, young: 0, mature: 0, suspended: 0, paused: 2 });
    expect(makro.stats?.ratings.days7).toEqual({ total: 1, correct: 1 });
    const vocabulary = byName("Vokabeln Englisch");
    expect(vocabulary.module).toBeUndefined();
    expect(vocabulary.paused).toBeUndefined();
    expect(vocabulary.stats).toMatchObject({ leeches: 1, cards: { suspended: 1 }, recall: { total: 1, correct: 0 } });
    expect(vocabulary.stats?.ratings).toEqual({ days7: { total: 1, correct: 1 }, days30: { total: 3, correct: 2 } });
  });

  it("carry no card's text: a sentinel front and back appear nowhere", () => {
    const text = JSON.stringify(agentCards(learningSnapshot(), NOW, true));
    expect(text).not.toContain(SENTINEL_FRONT);
    expect(text).not.toContain(SENTINEL_BACK);
  });
});
