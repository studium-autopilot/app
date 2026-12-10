import { describe, expect, it } from "vitest";
import { buildAgentCards } from "./build";
import { parseAgentCardsIndex, parseAgentCardsSegment } from "./parse";
import { smallCollection } from "./testing";

const segment = (notes: unknown[], chapters: unknown[] = []) => JSON.stringify({ v: 1, deck: "d", chapters, notes });
const index = (fields: Record<string, unknown>) => JSON.stringify({ v: 1, dayStartHour: 4, decks: [], segments: [], leftOut: [], ...fields });
const deck = (extra: Record<string, unknown> = {}) => ({
  id: "d",
  title: "T",
  notes: 1,
  cards: 1,
  new: 1,
  lapsed: 0,
  leech: 0,
  suspended: 0,
  first: 0,
  segments: 1,
  ...extra,
});

describe("parseAgentCardsSegment", () => {
  it("reads a note without states as new cards", () => {
    const read = parseAgentCardsSegment(segment([["k1", 0, 1, "vorne", "hinten"]]));
    expect(read.ok && read.value.cards.map((c) => [c.id, c.stats.phase, c.stats.lastRating, c.chapter])).toEqual([
      ["k1", "new", null, null],
      ["k1-r", "new", null, null],
    ]);
  });

  it("says where the first problem is", () => {
    expect(parseAgentCardsSegment("{")).toEqual({ ok: false, path: [] });
    expect(parseAgentCardsSegment(JSON.stringify({ v: 2, deck: "d", chapters: [], notes: [] }))).toEqual({ ok: false, path: ["v"] });
    expect(parseAgentCardsSegment(segment([["k1", 0, 3, "a", "b"]]))).toEqual({ ok: false, path: ["notes", 0] });
    expect(parseAgentCardsSegment(segment([["k1", 0, 0, "a", "b", 2]], ["Kapitel"]))).toEqual({ ok: false, path: ["notes", 0, 5] });
    // A reversed note has two cards; one state tuple doesn't match it.
    expect(parseAgentCardsSegment(segment([["k1", 0, 1, "a", "b", 0, [0]]]))).toEqual({ ok: false, path: ["notes", 0, 6] });
    expect(parseAgentCardsSegment(segment([["k1", 0, 0, "a", "b", 0, [[7]]]]))).toEqual({ ok: false, path: ["notes", 0, 6, 0, 0] });
    expect(parseAgentCardsSegment(segment([["k1", 0, 0, "a", "b", 0, [[2, 0, 1, 1, 1, 1, 1, 1, 0, 5]]]]))).toEqual({ ok: false, path: ["notes", 0, 6, 0, 9] });
    expect(parseAgentCardsSegment(segment([["k1", 0, 0, "a", "b", 0, [[2, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 4]]]]))).toEqual({ ok: false, path: ["notes", 0, 6, 0, 12] });
    expect(parseAgentCardsSegment(segment([["k1", 0, 0, "a", "b", 0, ["x"]]]))).toEqual({ ok: false, path: ["notes", 0, 6, 0] });
  });

  it("reads every segment the builder writes", () => {
    for (const s of buildAgentCards(smallCollection()).segments) expect(parseAgentCardsSegment(s.json).ok).toBe(true);
  });
});

describe("parseAgentCardsIndex", () => {
  it("reads a deck's optional fields as their defaults", () => {
    const read = parseAgentCardsIndex(index({ decks: [deck()], segments: [[0, 1, 1, 1, 0, 0, 0]] }));
    expect(read.ok && read.value.decks[0]).toMatchObject({ module: null, paused: false, tooLarge: [] });
    expect(read.ok && read.value.segments[0]?.earliestDue).toBeNull();
  });

  it("says where the first problem is", () => {
    expect(parseAgentCardsIndex("[]")).toEqual({ ok: false, path: [] });
    expect(parseAgentCardsIndex(index({ v: 2 }))).toEqual({ ok: false, path: ["v"] });
    expect(parseAgentCardsIndex(index({ dayStartHour: 24 }))).toEqual({ ok: false, path: ["dayStartHour"] });
    expect(parseAgentCardsIndex(index({ decks: [deck({ paused: false })], segments: [[0, 1, 1, 1, 0, 0, 0]] }))).toEqual({ ok: false, path: ["decks", 0, "paused"] });
    expect(parseAgentCardsIndex(index({ decks: [deck()], segments: [[1, 1, 1, 1, 0, 0, 0]] }))).toEqual({ ok: false, path: ["segments", 0] });
    expect(parseAgentCardsIndex(index({ decks: [deck({ segments: 2 })], segments: [[0, 1, 1, 1, 0, 0, 0]] }))).toEqual({ ok: false, path: ["decks", 0, "segments"] });
    expect(parseAgentCardsIndex(index({ leftOut: [{ id: "x", title: "T", notes: 1 }] }))).toEqual({ ok: false, path: ["leftOut", 0, "cards"] });
  });
});
