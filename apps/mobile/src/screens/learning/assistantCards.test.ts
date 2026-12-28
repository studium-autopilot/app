import { describe, expect, it } from "vitest";
import type { AssistantChange, ChangedCards } from "../../state/assistantChanges";
import { cardParts } from "./assistantCards";
import { undoToast } from "./assistantLine";

const note = (id: string) => ({
  note: {
    id,
    deckId: "d1",
    kind: "basic" as const,
    front: "",
    back: "",
    chapter: null,
    position: 0,
    sourceKey: null,
  },
});
const record = (cards: Partial<ChangedCards> | null, more: Partial<AssistantChange> = {}): AssistantChange => ({
  id: "c1",
  from: null,
  sent: 0,
  appliedAt: 0,
  module: null,
  rows: [],
  missing: 0,
  kept: 0,
  shareKept: false,
  broken: false,
  ...(cards
    ? {
        cards: {
          deckId: "d1",
          title: "Mathe",
          moduleCode: null,
          added: [],
          rewritten: [],
          removed: [],
          at: 0,
          by: "",
          ...cards,
        },
      }
    : {}),
  ...more,
});
const said = (...records: AssistantChange[]) => cardParts(records).filter((part) => part !== null);

describe("what the line says of changed cards", () => {
  it("counts each kind and names the deck", () => {
    expect(said(record({ added: ["k1", "k2", "k3"] }))).toEqual(["3 Karten neu in „Mathe“"]);
    expect(said(record({ added: ["k1"], rewritten: [note("k2"), note("k3")], removed: [{ id: "k4" }] }))).toEqual([
      "1 Karte neu, 2 geändert, 1 gelöscht in „Mathe“",
    ]);
  });

  it("counts a card once however many changes touched it, by what is left of it", () => {
    const newest = record({ rewritten: [note("k1"), note("k2")], removed: [{ id: "k3" }, { id: "k4" }] });
    const older = record({ added: ["k1", "k4"], rewritten: [note("k2"), note("k3")] });
    expect(said(newest, older)).toEqual(["1 Karte neu, 1 geändert, 1 gelöscht in „Mathe“"]);
  });

  it("counts the decks when there are several", () => {
    expect(
      said(record({ added: ["k1"] }), record({ deckId: "d2", title: "Statistik", removed: [{ id: "k9" }] })),
    ).toEqual(["1 Karte neu, 1 gelöscht in 2 Stapeln"]);
  });

  it("leaves out a deck whose only new card went again", () => {
    const gone = record({ removed: [{ id: "k1" }] });
    const added = record({ added: ["k1"] });
    expect(said(gone, added, record({ deckId: "d2", title: "Statistik", added: ["k2"] }))).toEqual([
      "1 Karte neu in „Statistik“",
    ]);
  });

  it("says a deck's new name and module, from before the oldest change to after the newest", () => {
    const newest = record({ title: "C", moduleCode: "S100", deckBefore: { title: "B", moduleCode: "S100" } });
    const older = record({ title: "B", moduleCode: "S100", deckBefore: { title: "A", moduleCode: null } });
    expect(said(newest, older)).toEqual(["„A“ heißt jetzt „C“", "„C“ gehört jetzt zu S100"]);
  });

  it("says what it left alone", () => {
    expect(said(record(null, { cardsGone: 1, cardsKept: 2 }))).toEqual([
      "1 Karte gab es schon nicht mehr",
      "2 Karten hattest du seitdem selbst geändert, sie bleiben",
    ]);
  });
});

describe("the toast after Rückgängig", () => {
  const toast = (cardsKept: number, kept = 0, undone = 1) => undoToast({ undone, kept, shareKept: false, cardsKept });
  it("names the cards that stay", () => {
    expect(toast(1)).toBe("Rückgängig gemacht. 1 Karte hast du seitdem selbst geändert oder gelernt, die bleibt.");
    expect(toast(2, 1)).toBe(
      "Rückgängig gemacht. 1 Kapitel und 2 Karten hast du seitdem selbst geändert oder gelernt, die bleiben.",
    );
    expect(undoToast({ undone: 1, kept: 0, shareKept: false, decksKept: 1 })).toBe(
      "Rückgängig gemacht. 1 Stapel hast du seitdem selbst geändert, der bleibt.",
    );
    expect(toast(3, 0, 0)).toBe("Nichts rückgängig gemacht. Das alles hast du seitdem selbst geändert oder gelernt.");
  });
});
