import type { AgentCardsInput } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { CARD_QUEUE } from "../client/contract";
import { memoryPlanInbox, testPlanWriter } from "../plan/testing";
import { callTool, errorOf, fixedClock, testHandler, type ToolCall } from "../testing";
import { MAX_RESULT_BYTES } from "../tools/result";
import { CARDS, cardsLoad, longDeck } from "./testing";

type Card = Record<string, unknown> & { note: string };

const rowsOf = (result: ToolCall) => (result.structuredContent as { cards: Card[] }).cards;

async function handlerOf(
  cards: Omit<AgentCardsInput, "leaveOut"> = CARDS,
  options: Parameters<typeof cardsLoad>[1] = {},
) {
  const { load, reads } = await cardsLoad(cards, options);
  const plan = testPlanWriter(fixedClock(), memoryPlanInbox().store, undefined, undefined, CARD_QUEUE);
  const { handle } = await testHandler({ plan, deletes: true, cards: load });
  const call = (args: Record<string, unknown> = {}) => callTool(handle, "flashcards", args);
  const cardsOf = async (args: Record<string, unknown>) => rowsOf(await call(args)).map((card) => card.note);
  return { call, cardsOf, reads };
}

describe("flashcards", () => {
  it("lists the decks without arguments, reading only the index", async () => {
    const { call, reads } = await handlerOf();
    const out = (await call()).structuredContent;
    expect(out?.decks).toEqual([
      {
        deck: "deck-mathe",
        name: "Mathe Kapitel 3",
        module: "S100",
        notes: 3,
        cards: 4,
        new: 1,
        forgotten_before: 2,
        leeches: 1,
      },
      { deck: "deck-spanisch", name: "Spanisch", notes: 2, cards: 3, new: 2 },
      { deck: "deck-alt", name: "Altklausur", module: "B180", notes: 1, cards: 1, new: 1, paused: true },
    ]);
    expect(out?.cards).toBeUndefined();
    expect(reads()).toBe(0);
  });

  it("gives a deck's cards with their text and how each sits, the most forgotten first", async () => {
    const { call } = await handlerOf();
    const cards = (await call({ deck: "deck-mathe" })).structuredContent?.cards as Card[];
    expect(cards.map((card) => card.note)).toEqual(["k00000b", "k00000a", "k00000c"]);
    expect(cards[0]).toMatchObject({
      kind: "cloze",
      front: "Der {{c1::Schattenpreis}} ist {{c2::λ}}.",
      cards: [
        { gap: 1, status: "scheduled" },
        { gap: 2, status: "due", forgotten: 5, leech: true },
      ],
    });
    expect(cards[1]).toMatchObject({
      chapter: "Optimierung",
      status: "due",
      due: "2026-11-16",
      forgotten: 2,
      again: 1,
      last_rating: "good",
    });
    expect(cards[1]?.recall).toBeGreaterThan(0.5);
    expect(cards[2]).toEqual({ note: "k00000c", front: "Neue Karte", back: "noch nie gelernt", status: "new" });
  });

  it("filters by due, new and hard, by words inside words, and by module", async () => {
    const { cardsOf, call } = await handlerOf();
    expect(await cardsOf({ only: "due" })).toEqual(["k00000b", "k00000a"]);
    expect(await cardsOf({ only: "hard" })).toEqual(["k00000b", "k00000a"]);
    // A paused deck's cards are new too, though their status is paused.
    expect(await cardsOf({ only: "new" })).toEqual(["k00000c", "k00000d", "k00000e", "k00000f"]);
    expect(await cardsOf({ query: "FUNKTION optimierung" })).toEqual(["k00000a"]);
    expect(await cardsOf({ query: "haus", module: "S100" })).toEqual([]);
    expect(await cardsOf({ query: "haus" })).toEqual(["k00000d"]);
    expect((await call({ module: "b 180" })).structuredContent?.decks).toHaveLength(1);
  });

  it("cleans card text like any result and says so on the note", async () => {
    const { call } = await handlerOf();
    const out = (await call({ query: "quelle" })).structuredContent;
    expect(out?.cards).toEqual([
      {
        note: "k00000e",
        deck: "deck-spanisch",
        front: "Quelle",
        back: "siehe hier (evil.example)",
        altered: true,
        status: "new",
      },
    ]);
    expect(out?.next).toContain("altered");
  });

  it("goes through a long deck with its cursor: every note once, each answer under the cap, few reads a call", async () => {
    const { deck, notes } = longDeck("deck-lang", 900);
    const { call, reads } = await handlerOf({ ...CARDS, decks: [deck], notes, states: new Map(), reviews: [] });
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let round = 0; round < 60; round++) {
      const before = reads();
      const result = await call({ deck: deck.id, ...(cursor ? { cursor } : {}) });
      expect(reads() - before).toBeLessThanOrEqual(6);
      expect(new TextEncoder().encode(result.content[0]?.text ?? "").length).toBeLessThanOrEqual(MAX_RESULT_BYTES);
      seen.push(...rowsOf(result).map((card) => card.note));
      cursor = result.structuredContent?.next_cursor as string | undefined;
      if (!cursor) break;
    }
    expect(cursor).toBeUndefined();
    expect(seen).toEqual(notes.map((note) => note.id));
  });

  it("names decks left out for the cap instead of hiding them", async () => {
    const long = longDeck("deck-lang", 400);
    const cards = { ...CARDS, decks: [...CARDS.decks, long.deck], notes: [...CARDS.notes, ...long.notes] };
    const { call } = await handlerOf(cards, { maxBytes: 4_000 });
    const out = (await call()).structuredContent;
    expect(out?.decks).toHaveLength(3);
    expect(out?.left_out).toEqual([{ deck: "deck-lang", name: "Lang deck-lang", cards: 400 }]);
    expect(out?.next).toContain("left_out");
  });

  it("refuses a cursor of another pack, an unknown deck and a pack replaced mid-read", async () => {
    const { call } = await handlerOf();
    expect(errorOf(await call({ cursor: "0.1.AAAAAAAA" })).message).toContain("changed");
    expect(errorOf(await call({ cursor: "x" })).code).toBe("invalid_argument");
    const unknown = errorOf(await call({ deck: "deck-nope" }));
    expect(unknown.code).toBe("unknown_deck");
    expect(unknown.hint).toContain('"Spanisch" (deck-spanisch)');
    const replaced = await handlerOf(CARDS, { replaced: true });
    expect(errorOf(await replaced.call({ deck: "deck-mathe" })).code).toBe("not_available");
  });
});
