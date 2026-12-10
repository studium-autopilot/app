import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "../learning/cardState";
import { cardFace } from "../learning/cards";
import type { Rating } from "../learning/fsrs";
import { buildAgentCards } from "./build";
import { parseAgentCardsIndex, parseAgentCardsSegment } from "./parse";
import { NOW, review, smallCollection, TODAY } from "./testing";
import type { AgentCard, AgentCardsIndex, AgentCardStats } from "./types";

/** The summary K20 names, written out from a stored state: what the agent must read back. */
function expectedStats(state: CardState | undefined, lastRating: Rating | null, again: number): AgentCardStats {
  const s = state ?? newCardState();
  const learning = s.phase === "learning" || s.phase === "relearning";
  return {
    phase: s.phase,
    step: s.step,
    dueDay: s.phase === "review" ? s.dueDay : null,
    dueAt: learning ? s.dueAt : null,
    intervalDays: s.intervalDays,
    stability: s.stability,
    difficulty: s.difficulty,
    lastReviewAt: s.lastReviewAt || null,
    reps: s.reps,
    lapses: s.lapses,
    suspended: s.suspended,
    leech: s.leech,
    buriedDay: s.buriedDay,
    introducedDay: s.introducedDay,
    lastRating,
    again,
  };
}

function readAll(input = smallCollection()): { index: AgentCardsIndex; cards: AgentCard[] } {
  const built = buildAgentCards(input);
  const index = parseAgentCardsIndex(built.index);
  if (!index.ok) throw new Error(`index: ${index.path.join(".")}`);
  const cards: AgentCard[] = [];
  for (const segment of built.segments) {
    const read = parseAgentCardsSegment(segment.json);
    if (!read.ok) throw new Error(`segment: ${read.path.join(".")}`);
    expect(read.value.deck).toBe(segment.deck);
    cards.push(...read.value.cards);
  }
  return { index: index.value, cards };
}

describe("buildAgentCards → parse", () => {
  const input = smallCollection();
  const { index, cards } = readAll(input);
  const byId = new Map(cards.map((card) => [card.id, card]));

  it("gives back every card of the decks it shares, a deck's lapsed notes first (most lapses first), then deck order", () => {
    expect(cards.map((card) => card.id)).toEqual([
      "k00000b", "k00000b-r", "k00000a", "k00000c", "k00000d", "k00000d-r",
      "k00001b", "k00001a-c1", "k00001a-c2",
      "k00002a",
    ]);
    expect(cards.map((card) => card.rank)).toEqual([1, 1, 0, 2, 3, 3, 1, 0, 0, 0]);
  });

  it("carries each card's text as the note syntax and cardFace give it: reverse sides swapped, cloze text with its gap and extra", () => {
    expect(byId.get("k00000a")?.text).toEqual({ kind: "basic", front: "la casa", back: "das Haus" });
    expect(byId.get("k00000b")?.text).toEqual({ kind: "reversed", front: "el perro", back: "der Hund" });
    expect(byId.get("k00000b-r")?.text).toEqual({ kind: "reversed", front: "der Hund", back: "el perro", side: "reverse" });
    const text = "Ein {{c1::Monopol}} hat {{c2::einen Anbieter::wie viele?}}.";
    expect(byId.get("k00001a-c1")?.text).toEqual({ kind: "cloze", text, gap: 1, extra: "Marktformen nach Stackelberg" });
    expect(byId.get("k00001a-c2")?.text).toEqual({ kind: "cloze", text, gap: 2, extra: "Marktformen nach Stackelberg" });
    expect(byId.get("k00001b")?.text).toEqual({ kind: "basic", front: "Was ist der Grenznutzen?", back: "Der Nutzen der letzten Einheit.\nZweite Zeile 🙂" });
    for (const card of cards) {
      const note = input.notes.find((n) => n.id === card.note)!;
      const face = cardFace(note, card.text.kind === "cloze" ? card.text.gap : card.id.endsWith("-r") ? 1 : 0);
      if (face.kind === "text" && card.text.kind !== "cloze") expect([card.text.front, card.text.back]).toEqual([face.prompt, face.answer]);
    }
  });

  it("carries deck and chapter", () => {
    expect(cards.map((card) => [card.id, card.deck, card.chapter])).toEqual([
      ["k00000b", "d-vocab", "Lektion 1"],
      ["k00000b-r", "d-vocab", "Lektion 1"],
      ["k00000a", "d-vocab", "Lektion 1"],
      ["k00000c", "d-vocab", "Lektion 2"],
      ["k00000d", "d-vocab", null],
      ["k00000d-r", "d-vocab", null],
      ["k00001b", "d-micro", "Kapitel 1"],
      ["k00001a-c1", "d-micro", "Kapitel 3: Märkte"],
      ["k00001a-c2", "d-micro", "Kapitel 3: Märkte"],
      ["k00002a", "d-stat", null],
    ]);
  });

  it("gives back every card's stats: the stored state, the last rating and how often it was rated Again", () => {
    const last: Record<string, [Rating | null, number]> = {
      k00000a: [4, 0],
      k00000b: [2, 2],
      "k00000b-r": [1, 1],
      k00000c: [null, 0],
      k00000d: [null, 0],
      "k00000d-r": [null, 0],
      k00001b: [1, 1],
      "k00001a-c1": [3, 0],
      "k00001a-c2": [3, 1],
      k00002a: [null, 0],
    };
    for (const card of cards) {
      const [rating, again] = last[card.id]!;
      expect(card.stats, card.id).toEqual(expectedStats(input.states.get(card.id), rating, again));
    }
  });

  it("keeps the suspended, leech and buried marks", () => {
    expect(byId.get("k00001b")?.stats).toMatchObject({ suspended: true, leech: true, lapses: 9 });
    expect(byId.get("k00000b")?.stats).toMatchObject({ suspended: false, leech: true, lapses: 3 });
    expect(byId.get("k00000a")?.stats).toMatchObject({ suspended: false, leech: false });
    expect(byId.get("k00000d")?.stats).toMatchObject({ phase: "new", buriedDay: TODAY });
    expect(byId.get("k00000b-r")?.stats).toMatchObject({ phase: "relearning", dueAt: NOW + 10 * 60_000, dueDay: null });
  });

  it("indexes every shared deck with its counts and segments, names the left-out deck, and skips notes without a deck", () => {
    expect(index.dayStartHour).toBe(4);
    expect(index.decks.map(({ id, title, module, paused, notes, cards: c, new: fresh, lapsed, leech, suspended, first, segments, tooLarge }) => ({
      id, title, module, paused, notes, cards: c, new: fresh, lapsed, leech, suspended, first, segments, tooLarge,
    }))).toEqual([
      { id: "d-vocab", title: "Spanisch Wörter", module: null, paused: false, notes: 4, cards: 6, new: 3, lapsed: 2, leech: 1, suspended: 0, first: 0, segments: 1, tooLarge: [] },
      { id: "d-micro", title: "Mikro: Marktformen", module: "MIK-1", paused: false, notes: 2, cards: 3, new: 0, lapsed: 2, leech: 1, suspended: 1, first: 1, segments: 1, tooLarge: [] },
      { id: "d-stat", title: "Statistik", module: "STA-2", paused: true, notes: 1, cards: 1, new: 0, lapsed: 0, leech: 0, suspended: 0, first: 2, segments: 1, tooLarge: [] },
    ]);
    expect(index.segments).toEqual([
      // Review cards by their review day: rated 9, 14 and 17 days ago, each due a week after its rating.
      { deck: 0, notes: 4, cards: 6, new: 3, lapsed: 2, leech: 1, earliestDue: TODAY - 2 },
      { deck: 1, notes: 2, cards: 3, new: 0, lapsed: 2, leech: 1, earliestDue: TODAY - 7 },
      { deck: 2, notes: 1, cards: 1, new: 0, lapsed: 0, leech: 0, earliestDue: TODAY - 10 },
    ]);
    expect(index.leftOut).toEqual([{ id: "d-left", title: "Französisch", module: null, paused: false, notes: 1, cards: 2 }]);
    expect(cards.some((card) => card.deck === "d-left" || card.deck === "d-gone")).toBe(false);
  });

  it("writes a card never touched as 0 and cuts trailing defaults off a note", () => {
    const built = buildAgentCards(smallCollection());
    const vocab = JSON.parse(built.segments[0]!.json) as { chapters: string[]; notes: unknown[][] };
    expect(vocab.chapters).toEqual(["Lektion 1", "Lektion 2"]);
    expect(vocab.notes.find((n) => n[0] === "k00000c")).toEqual(["k00000c", 2, 0, "el gato", "die Katze", 2]);
    expect(vocab.notes.find((n) => n[0] === "k00000d")).toEqual(["k00000d", 3, 1, "la mesa", "der Tisch", 0, [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, TODAY], 0]]);
  });

  it("sorts lapsed notes by their cards' lapses together, ties in deck order", () => {
    const input2 = smallCollection();
    const states = new Map(input2.states);
    states.set("k00000c", review({ lapses: 4 }));
    states.set("k00000a", review({ lapses: 4 }));
    const { cards: sorted } = readAll({ ...input2, states });
    expect(sorted.filter((card) => card.deck === "d-vocab").map((card) => card.id)).toEqual(["k00000a", "k00000b", "k00000b-r", "k00000c", "k00000d", "k00000d-r"]);
  });

  it("dates a deck by its cards' review days: a learnt card never, one not learnt yet at most a week after its rating", () => {
    const input2 = smallCollection();
    const states = new Map(input2.states);
    // Learnt (stability ≥ 21): its FSRS due day long past, yet it comes back only in a check.
    states.set("k00002a", review({ stability: 40, intervalDays: 40, dueDay: TODAY - 30 }));
    expect(readAll({ ...input2, states }).index.segments[2]?.earliestDue).toBeNull();
    // Not learnt, rated today with an FSRS interval of 20 days: due in 7.
    states.set("k00002a", review({ stability: 15, intervalDays: 20, dueDay: TODAY + 20 }));
    expect(readAll({ ...input2, states }).index.segments[2]?.earliestDue).toBe(TODAY + 7);
  });

  it("builds an empty index for no decks", () => {
    const built = buildAgentCards({ decks: [], notes: [], states: new Map(), reviews: [], dayStartHour: 5 });
    expect(built.segments).toEqual([]);
    expect(parseAgentCardsIndex(built.index)).toEqual({ ok: true, value: { v: 1, dayStartHour: 5, decks: [], segments: [], leftOut: [] } });
  });
});
