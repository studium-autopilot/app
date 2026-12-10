import { describe, expect, it } from "vitest";
import { deckChapters } from "./deckChapters";

describe("deckChapters", () => {
  it("groups the cards by chapter in the order the chapters first appear, cards in their order", () => {
    const notes = [
      { id: "a", chapter: "Kapitel 2" },
      { id: "b" },
      { id: "c", chapter: "Kapitel 1" },
      { id: "d", chapter: "Kapitel 2" },
      { id: "e", chapter: null },
    ];
    expect(deckChapters(notes).map((g) => [g.chapter, g.notes.map((n) => n.id)])).toEqual([
      ["Kapitel 2", ["a", "d"]],
      ["", ["b", "e"]],
      ["Kapitel 1", ["c"]],
    ]);
  });

  it("has no group for an empty deck", () => {
    expect(deckChapters([])).toEqual([]);
  });
});
