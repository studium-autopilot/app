import { afterEach, describe, expect, it } from "vitest";
import { close, closeStores, twoCards } from "./testing/cardStore";

afterEach(closeStores);

describe("cards of a deck", () => {
  it("brings a deleted card back with Rückgängig, with its review history, also after a restart", async () => {
    const { store, open } = await twoCards();
    const session = await store.actions.learning.startLearning({});
    const rated = session.getSnapshot().card!;
    await session.answer(3, 3000);
    session.close();
    const deckId = rated.deckId;
    const order = store
      .getSnapshot()
      .learning.notes(deckId)
      .map((n) => n.id);
    const before = store
      .getSnapshot()
      .learning.notes(deckId)
      .find((n) => n.id === rated.noteId);
    await store.actions.learning.deleteNote(rated.noteId);
    expect(
      store
        .getSnapshot()
        .learning.notes(deckId)
        .map((n) => n.id),
    ).not.toContain(rated.noteId);
    await store.actions.learning.restoreNote(rated.noteId);
    const back = (s: typeof store) => ({
      note: s
        .getSnapshot()
        .learning.notes(deckId)
        .find((n) => n.id === rated.noteId),
      cards: s.getSnapshot().learning.noteCards(rated.noteId),
    });
    expect(back(store).note).toEqual(before);
    expect(back(store).cards).toMatchObject([{ cardId: rated.cardId, status: expect.not.stringMatching(/^new$/) }]);
    expect(back(store).cards[0]!.reviews).toHaveLength(1);
    // The restored note stands where it stood.
    expect(
      store
        .getSnapshot()
        .learning.notes(deckId)
        .map((n) => n.id),
    ).toEqual(order);
    await close(store);
    const again = await open();
    expect(back(again).note).toEqual(before);
    expect(back(again).cards[0]!.reviews).toHaveLength(1);
  });

  it("brings a deleted last card back after the card added since, never on its place (review r2: A:0 B:1 D:2 C:2)", async () => {
    const { store, deckId } = await twoCards();
    await store.actions.learning.addNote(deckId, { kind: "basic", front: "Modus", back: "der häufigste Wert" });
    const notes = () =>
      store
        .getSnapshot()
        .learning.notes(deckId)
        .map((n) => `${n.front}:${n.position}`);
    expect(notes()).toEqual(["Mittelwert:0", "Median:1", "Modus:2"]);
    const last = store.getSnapshot().learning.notes(deckId)[2]!.id;
    await store.actions.learning.deleteNote(last);
    await store.actions.learning.addNote(deckId, { kind: "basic", front: "Spannweite", back: "Maximum minus Minimum" });
    await store.actions.learning.restoreNote(last);
    expect(notes()).toEqual(["Mittelwert:0", "Median:1", "Spannweite:2", "Modus:3"]);
  });

  it("doesn't bring a card back into its deck deleted since", async () => {
    const { store, open, deckId } = await twoCards();
    const [first] = store.getSnapshot().learning.notes(deckId);
    await store.actions.learning.deleteNote(first!.id);
    await store.actions.learning.deleteDeck(deckId);
    await store.actions.learning.restoreNote(first!.id);
    expect(store.getSnapshot().learning.notes(deckId)).toEqual([]);
    expect(store.getSnapshot().learning.noteCards(first!.id)).toEqual([]);
    await close(store);
    const again = await open();
    expect(again.getSnapshot().learning.notes(deckId)).toEqual([]);
    expect(again.getSnapshot().learning.noteCards(first!.id)).toEqual([]);
  });

  it("moves a card to another deck with its history, last there, and keeps its chapter unless told", async () => {
    const { store, deckId } = await twoCards();
    const { learning } = store.actions;
    const other = await learning.addDeck({ title: "Mathe", moduleCode: null });
    await learning.addNote(other, { kind: "basic", front: "a", back: "b", chapter: " Kapitel 1 " });
    const [note] = store.getSnapshot().learning.notes(deckId);
    await learning.updateNote(note!.id, { kind: "basic", front: note!.front, back: note!.back, chapter: "Lage" });
    const session = await learning.startLearning({ deckId });
    await session.answer(4, 1000);
    expect(await learning.updateNote(note!.id, { kind: "basic", front: "Mittel", back: note!.back }, other)).toBe(
      "saved",
    );
    const now = store.getSnapshot().learning;
    expect(now.notes(deckId)).toHaveLength(1);
    expect(now.notes(other).map((n) => [n.front, n.chapter, n.position])).toEqual([
      ["a", "Kapitel 1", 0],
      ["Mittel", "Lage", 1],
    ]);
    expect(now.noteCards(note!.id)[0]?.reviews).toHaveLength(1);
    // An edit that says nothing of the deck leaves the card where it is now.
    await learning.updateNote(note!.id, { kind: "basic", front: "Mittelwert", back: note!.back });
    expect(
      store
        .getSnapshot()
        .learning.notes(other)
        .map((n) => n.front),
    ).toEqual(["a", "Mittelwert"]);
  });

  it("keeps what another device changed until the write in whatever the edit leaves out", async () => {
    const { store, deckId } = await twoCards();
    const { learning } = store.actions;
    const other = await learning.addDeck({ title: "Mathe", moduleCode: null });
    const id = store.getSnapshot().learning.notes(deckId)[0]!.id;
    const note = () => [deckId, other].flatMap((d) => store.getSnapshot().learning.notes(d)).find((n) => n.id === id);
    await learning.updateNote(id, { front: "Vom Handy", chapter: "Vom Handy" }, other);
    await learning.updateNote(id, { back: "Getippt" });
    expect(note()).toMatchObject({ front: "Vom Handy", back: "Getippt", chapter: "Vom Handy", deckId: other });
    // Back to the deck the form was opened from, chosen there: a move like any other.
    await learning.updateNote(id, { chapter: null }, deckId);
    expect(note()).toMatchObject({ front: "Vom Handy", back: "Getippt", chapter: null, deckId });
  });

  it("saves nothing of an edit whose chosen deck is gone, and keeps the card's place in its own deck", async () => {
    const { store, deckId } = await twoCards();
    const { learning } = store.actions;
    const before = store.getSnapshot().learning.notes(deckId);
    const edit = { kind: "basic", front: "Mittel", back: "neu" } as const;
    expect(await learning.updateNote(before[0]!.id, edit, "deck-gone")).toBe("noDeck");
    expect(store.getSnapshot().learning.notes(deckId)).toEqual(before);
    expect(await learning.updateNote(before[0]!.id, edit, deckId)).toBe("saved");
    expect(store.getSnapshot().learning.notes(deckId)[0]).toMatchObject({ front: "Mittel", position: 0 });
  });

  it("imports a German CSV, and leaves card text with semicolons to the card form", async () => {
    const { store, deckId } = await twoCards();
    const preview = (text: string) => store.actions.learning.previewImport(deckId, text);
    expect(await preview("Preis;Geld\nMenge;Stück")).toMatchObject({ added: 2, warnings: [] });
    expect(await preview("Soll; Haben :: zwei Seiten;\nBilanz :: Stand;")).toMatchObject({ added: 2, warnings: [] });
    expect((await preview("Ein Satz ohne Karte")).added).toBe(0);
    // Excel quotes a field with a line break: its second line has no semicolon of its own.
    expect(await preview('Preis;"Geld\nfür ein Gut"\nMenge;Stück')).toMatchObject({ added: 2, warnings: [] });
    expect((await preview('"nur; ein Feld"\nund ein Satz')).added).toBe(0);
  });

  it("imports a CSV with '::' in a field row by row, and card text that only looks like a table as cards", async () => {
    const { store, deckId } = await twoCards();
    const added = async (text: string) => {
      const plan = await store.actions.learning.previewImport(deckId, text);
      await plan.apply();
      const notes = store.getSnapshot().learning.notes(deckId);
      return notes.slice(notes.length - plan.added).map(({ front, back }) => [front, back]);
    };
    expect(await added("Preis;Verhältnis A :: B\nMenge;Stück")).toEqual([
      ["Preis", "Verhältnis A :: B"],
      ["Menge", "Stück"],
    ]);
    // An answer of two lines, each with a semicolon.
    expect(await added("Zwei Pflichten :: zahlen; abnehmen\nliefern; übereignen")).toEqual([
      ["Zwei Pflichten", "zahlen; abnehmen\nliefern; übereignen"],
    ]);
    // Most rows are cards.
    expect(await added("Kauf; Miete :: Verträge\nEid; Ehe :: Bund\nund; so weiter")).toHaveLength(2);
  });
});
