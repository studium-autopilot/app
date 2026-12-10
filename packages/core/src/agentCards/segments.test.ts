import { describe, expect, it } from "vitest";
import type { CardState } from "../learning/cardState";
import type { CardId } from "../learning/events";
import { buildAgentCards } from "./build";
import { parseAgentCardsIndex, parseAgentCardsSegment } from "./parse";
import { cutDeck, type NoteEntry } from "./segments";
import { threadCpu } from "../testing/threadCpu";
import { largeCollection, type Review } from "./testing";
import { AGENT_CARDS_SEGMENT_BYTES } from "./types";
import { utf8Length } from "./utf8";

const entry = (id: string, front: string, chapter: string | null = null): NoteEntry => ({
  note: { id, kind: "basic", front, back: "b", chapter },
  rank: 0,
  cards: [0],
  counts: { cards: 1, new: 1, lapsed: 0, leech: 0 },
  earliestDue: null,
});

describe("segments", () => {
  it("keeps every segment's JSON within 32 KiB of UTF-8 and fills each before starting the next", () => {
    const built = buildAgentCards(largeCollection(2_000, "lecture", 0));
    const index = parseAgentCardsIndex(built.index);
    if (!index.ok) throw new Error("index");
    expect(built.segments.length).toBeGreaterThan(index.value.decks.length * 3);
    for (const [i, segment] of built.segments.entries()) {
      const bytes = utf8Length(segment.json);
      expect(bytes).toBeLessThanOrEqual(AGENT_CARDS_SEGMENT_BYTES);
      const next = built.segments[i + 1];
      // Lecture notes are under 2 KB, so a segment followed by another of its deck has less room left than that.
      if (next && next.deck === segment.deck) expect(bytes).toBeGreaterThan(AGENT_CARDS_SEGMENT_BYTES - 2_048);
    }
  });

  it("counts bytes as UTF-8, not as string length", () => {
    const umlauts = "ä".repeat(90);
    const cut = cutDeck("d", Array.from({ length: 10 }, (_, i) => entry(`k${i}`, umlauts)), 600);
    for (const segment of cut.segments) expect(utf8Length(segment.json)).toBeLessThanOrEqual(600);
    expect(cut.segments.map((s) => s.info.notes)).toEqual([2, 2, 2, 2, 2]);
  });

  it("puts a chapter in a segment's table once and starts a new table in the next segment", () => {
    const cut = cutDeck("d", [entry("k1", "x".repeat(200), "Kapitel A"), entry("k2", "y".repeat(200), "Kapitel A"), entry("k3", "z".repeat(200), "Kapitel A")], 600);
    const read = cut.segments.map((s) => JSON.parse(s.json) as { chapters: string[]; notes: unknown[][] });
    expect(read.map((s) => s.chapters)).toEqual([["Kapitel A"], ["Kapitel A"]]);
    expect(read.map((s) => s.notes.map((n) => n[5]))).toEqual([[1, 1], [1]]);
  });

  it("reports a note too large for a segment of its own and goes on with the next", () => {
    const cut = cutDeck("d", [entry("k1", "kurz"), entry("k2", "x".repeat(700)), entry("k3", "kurz")], 600);
    expect(cut.tooLarge).toEqual(["k2"]);
    expect(cut.segments.map((s) => s.info.notes)).toEqual([2]);
  });
});

describe("build speed", () => {
  it("builds 10,000 notes with 100,000 ratings in well under a second, reading the review log once and each state once", () => {
    const input = largeCollection(10_000, "vocab", 100_000);
    let logReads = 0;
    const reviews = new Proxy(input.reviews as Review[], {
      get(target, key, receiver) {
        if (key === Symbol.iterator) logReads++;
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    let stateReads = 0;
    const states = { get: (id: CardId) => (stateReads++, input.states.get(id)) } as ReadonlyMap<CardId, CardState>;
    const { result: built, ms } = threadCpu(() => buildAgentCards({ ...input, reviews, states }));
    expect(ms).toBeLessThan(1_000);
    expect(logReads).toBe(1);
    const cards = built.segments.reduce((sum, s) => {
      const read = parseAgentCardsSegment(s.json);
      return sum + (read.ok ? read.value.cards.length : 0);
    }, 0);
    expect(cards).toBe(15_000);
    expect(stateReads).toBe(cards);
  });
});
