import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "../learning/cardState";
import type { Deck, Note } from "../learning/cards";
import { learningDayStart } from "../learning/day";
import type { CardId } from "../learning/events";
import { toDayNumber } from "../time/isoDate";
import { buildAgentCards, type AgentCardsInput } from "./build";
import { noteIdsInSegment, parseAgentCardsIndex, parseAgentCardsSegment } from "./parse";

const HOUR = 3_600_000;
const DAY_MS = 24 * HOUR;
const TODAY = toDayNumber("2026-11-23");
const NOW = learningDayStart(TODAY, 4) + 10 * HOUR;

const review = (extra: Partial<CardState> = {}): CardState => ({
  ...newCardState(),
  phase: "review",
  stability: 12,
  difficulty: 4.5,
  intervalDays: 12,
  dueDay: TODAY + 3,
  dueAt: learningDayStart(TODAY + 3, 4),
  lastReviewAt: NOW - 9 * DAY_MS,
  reps: 4,
  introducedDay: TODAY - 30,
  ...extra,
});

function sample(): AgentCardsInput {
  const decks: Deck[] = [
    { id: "d-vocab", moduleCode: null, title: "Spanisch", paused: false },
    { id: "d-micro", moduleCode: "MIK-1", title: "Mikro", paused: false },
    { id: "d-left", moduleCode: null, title: "Französisch", paused: false },
  ];
  const notes: Note[] = [
    {
      id: "k0b",
      deckId: "d-vocab",
      kind: "reversed",
      front: "el perro",
      back: "der Hund",
      chapter: "L1",
      position: 20,
    },
    { id: "k0a", deckId: "d-vocab", kind: "basic", front: "la casa", back: "das Haus", chapter: "L1", position: 10 },
    {
      id: "k1a",
      deckId: "d-micro",
      kind: "cloze",
      front: "Ein {{c1::Monopol}} hat {{c2::einen}}.",
      back: "Extra",
      chapter: "K3",
      position: 0,
    },
    { id: "k2a", deckId: "d-left", kind: "basic", front: "la maison", back: "das Haus", chapter: null, position: 0 },
  ];
  const states = new Map<CardId, CardState>([
    ["k0b", review({ lapses: 3, leech: true })],
    ["k0b-r", review({ phase: "relearning", lapses: 1, dueAt: NOW + 600_000, dueDay: 0 })],
    ["k1a-c1", review({ suspended: true, lapses: 9 })],
  ]);
  return {
    decks,
    notes,
    states,
    dayStartHour: 4,
    leaveOut: new Set(["d-left"]),
    reviews: [
      { cardId: "k0b", t: NOW - 20 * DAY_MS, rating: 1 },
      { cardId: "k0b", t: NOW - 9 * DAY_MS, rating: 2 },
    ],
  };
}

describe("buildAgentCards → parse", () => {
  it("round-trips basic, reversed, and cloze cards, puts lapsed notes first, and omits left-out decks", () => {
    const built = buildAgentCards(sample());
    const index = parseAgentCardsIndex(built.index);
    expect(index.ok).toBe(true);
    if (!index.ok) return;
    expect(index.value.leftOut.map((d) => d.id)).toEqual(["d-left"]);
    const cards = built.segments.flatMap((s) => {
      const read = parseAgentCardsSegment(s.json);
      if (!read.ok) throw new Error(read.path.join("."));
      return read.value.cards;
    });
    expect(cards.map((c) => c.id)).toEqual(["k0b", "k0b-r", "k0a", "k1a-c1", "k1a-c2"]);
    expect(cards.find((c) => c.id === "k0b-r")?.text).toEqual({
      kind: "reversed",
      front: "der Hund",
      back: "el perro",
      side: "reverse",
    });
    expect(cards.find((c) => c.id === "k1a-c2")?.text).toMatchObject({ kind: "cloze", gap: 2, extra: "Extra" });
    expect(cards.find((c) => c.id === "k0b")?.stats).toMatchObject({ lapses: 3, leech: true, lastRating: 2, again: 1 });
    expect(cards.find((c) => c.id === "k1a-c1")?.stats).toMatchObject({ suspended: true });
  });

  it("lists a segment's note ids without reading its cards, and never one a card's text imitates", () => {
    const input = sample();
    const trap = '["kfalsch",0,0,"x"] [';
    const notes = input.notes.map((note) => ({ ...note, front: `${trap}${note.front}`, chapter: "[" }));
    const built = buildAgentCards({ ...input, notes });
    for (const { deck, json } of built.segments) {
      const read = parseAgentCardsSegment(json);
      if (!read.ok) throw new Error("segment");
      expect(noteIdsInSegment(json, deck)).toEqual([...new Set(read.value.cards.map((card) => card.note))]);
      expect(noteIdsInSegment(json, "d-other")).toBeNull();
    }
  });

  it("rejects malformed index or segment JSON", () => {
    expect(parseAgentCardsIndex("{}").ok).toBe(false);
    expect(
      parseAgentCardsSegment(
        JSON.stringify({ v: 1, deck: "d", chapters: [], notes: [["k1", 0, 0, "a", "b", 0, [[-1]]]] }),
      ).ok,
    ).toBe(false);
  });

  it("refuses a due day no date can name, and a segment past the cap before it parses anything", () => {
    const index = JSON.parse(buildAgentCards(sample()).index) as { segments: number[][] };
    index.segments[0]![6] = Number.MAX_SAFE_INTEGER;
    expect(parseAgentCardsIndex(JSON.stringify(index))).toEqual({ ok: false, path: ["segments", 0, 6] });
    const long = { v: 1, deck: "d", chapters: [], notes: [["k1a2b3c", 0, 0, "ä".repeat(16_400), "b"]] };
    expect(parseAgentCardsSegment(JSON.stringify(long))).toEqual({ ok: false, path: [] });
  });
});
