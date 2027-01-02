import { afterEach, describe, expect, it } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { close, closeStores, twoCards } from "./testing/cardStore";

afterEach(closeStores);

describe("learning session", () => {
  it("rates the card on screen even when a learning step falls due before the answer", async () => {
    const { store, advance } = await twoCards();
    const session = await store.actions.learning.startLearning({});
    const first = session.getSnapshot().card?.cardId;
    await session.answer(1, 2000);
    advance(5_000);
    const second = session.getSnapshot().card?.cardId;
    expect(second).not.toBe(first);
    // The first card's one-minute step falls due while the second card is still on screen.
    advance(70_000);
    await session.answer(3, 40_000);
    // The second card went into its next step, so the first card, due again, is shown now.
    expect(session.getSnapshot().card?.cardId).toBe(first);
    // Both cards are still in their learning steps: answered, but not done for today.
    expect(session.getSnapshot()).toMatchObject({ done: 0, remaining: 2 });
  });

  it("suspends the card on screen and goes on; an edit shows in the session", async () => {
    const { store } = await twoCards();
    const session = await store.actions.learning.startLearning({});
    const first = session.getSnapshot().card;
    await session.setCard("suspend");
    const second = session.getSnapshot().card;
    expect(second?.cardId).not.toBe(first?.cardId);
    expect(session.getSnapshot()).toMatchObject({ done: 0, remaining: 1 });
    expect(store.getSnapshot().learning.noteCards(first!.noteId)[0]?.status).toBe("suspended");
    await store.actions.learning.updateNote(second!.noteId, {
      kind: "basic",
      front: "Zentralwert",
      back: "der mittlere Wert",
    });
    await session.refresh();
    expect(session.getSnapshot().card).toMatchObject({ cardId: second?.cardId, face: { prompt: "Zentralwert" } });
  });

  it("applies Lernoptionen from then on: today's plan changes, cards keep their dates, and they stay after a restart", async () => {
    const { store, open, advance } = await twoCards();
    expect(store.getSnapshot().learning.due.new).toBe(2);
    await store.actions.learning.setLearningOptions({ newPerModule: 1 });
    expect(store.getSnapshot().learning.due).toMatchObject({ new: 1, heldBack: 1 });
    const session = await store.actions.learning.startLearning({});
    await session.answer(3, 2000);
    advance(10 * 60_000);
    await session.answer(3, 2000);
    const dates = () => {
      const learning = store.getSnapshot().learning;
      return learning.notes(learning.decks[0]!.deck.id).map((note) => learning.noteCards(note.id)[0]?.due ?? null);
    };
    const before = dates();
    expect(before.filter(Boolean)).toHaveLength(1);
    await store.actions.learning.setLearningOptions({ desiredRetention: 0.8 });
    expect(dates()).toEqual(before);
    await close(store);
    expect((await open()).getSnapshot().learning.options).toMatchObject({ newPerModule: 1, desiredRetention: 0.8 });
  });

  it("says when learning steps longer than 20 minutes come back, and goes on with them then", async () => {
    const { store, advance } = await twoCards();
    await store.actions.learning.setLearningOptions({ learningSteps: [1, 60] });
    const session = await store.actions.learning.startLearning({});
    await session.answer(3, 2000);
    await session.answer(3, 2000);
    // Both cards wait in their hour step: nothing to show, but the session knows when they come back.
    advance(60_000);
    await session.refresh();
    expect(session.getSnapshot()).toMatchObject({ card: null, waiting: { count: 2 } });
    advance(60 * 60_000);
    await session.refresh();
    expect(session.getSnapshot()).toMatchObject({ waiting: null, card: { face: { kind: "text" } } });
  });

  it("counts cards, not answers, and stops at the daily goal until the student goes on", async () => {
    const { store, advance } = await twoCards();
    await store.actions.learning.setLearningOptions({ dailyGoal: 1 });
    const session = await store.actions.learning.startLearning({});
    expect(session.getSnapshot()).toMatchObject({
      done: 0,
      remaining: 2,
      goal: { today: 0, goal: 1 },
      checkpoint: false,
    });
    const first = session.getSnapshot().card!.cardId;
    await session.answer(1, 2000);
    expect(session.getSnapshot()).toMatchObject({ done: 0, remaining: 2 });
    await session.answer(4, 2000);
    expect(session.getSnapshot()).toMatchObject({
      card: null,
      waiting: null,
      checkpoint: true,
      done: 1,
      remaining: 1,
      goal: { today: 1 },
    });
    // At the checkpoint a rating has no card to go to.
    await session.answer(4, 2000);
    expect(session.getSnapshot()).toMatchObject({ checkpoint: true, done: 1 });
    await session.keepGoing();
    expect(session.getSnapshot()).toMatchObject({ checkpoint: false, card: { cardId: first } });
    advance(60_000);
    await session.answer(4, 2000);
    expect(session.getSnapshot()).toMatchObject({
      card: null,
      checkpoint: false,
      done: 2,
      remaining: 0,
      goal: { today: 2, goal: 1 },
    });
    // A second round the same day doesn't stop at the goal again.
    session.close();
    expect((await store.actions.learning.startLearning({})).getSnapshot()).toMatchObject({
      checkpoint: false,
      goal: { today: 2 },
    });
  });

  it("goes on counting after a restart: the device clock comes from the log", async () => {
    const { store, env, open, advance } = await twoCards();
    await (await store.actions.learning.startLearning({})).answer(3, 3000);
    await close(store);
    advance(60_000);
    const again = await open();
    await (await again.actions.learning.startLearning({})).answer(3, 3000);
    await close(again);
    const db = openNodeDb(env.dbPath);
    const events = await db.all<{ seq: number; t: number }>("SELECT seq, t FROM learning_event ORDER BY seq");
    await db.close();
    expect(events.map((e) => e.seq)).toEqual([0, 1]);
    expect(events[1]!.t).toBeGreaterThan(events[0]!.t);
  });

  it("puts a card on screen anew when it comes straight back, so its answer hides again", async () => {
    const { store, deckId } = await twoCards();
    const [first] = store.getSnapshot().learning.notes(deckId);
    await store.actions.learning.deleteNote(first!.id);
    const session = await store.actions.learning.startLearning({});
    const before = session.getSnapshot();
    await session.answer(1, 2000);
    const after = session.getSnapshot();
    // Neither the card nor the count of done cards tells the two apart.
    expect([after.card?.cardId, after.done]).toEqual([before.card?.cardId, before.done]);
    expect(after.showing).toBeGreaterThan(before.showing);
    // Planned again under an open answer (a sync, the card sheet), it is still the same showing.
    await session.refresh();
    expect(session.getSnapshot().showing).toBe(after.showing);
  });

  it("takes back a suspended and a buried card as it takes back an answer, latest first", async () => {
    const { store, open } = await twoCards();
    const session = await store.actions.learning.startLearning({});
    const first = session.getSnapshot().card!;
    await session.setCard("suspend");
    const second = session.getSnapshot().card!;
    await session.answer(4, 1000);
    expect(session.getSnapshot()).toMatchObject({ card: null, done: 1, canUndo: true });
    await session.undo();
    expect(session.getSnapshot()).toMatchObject({ card: { cardId: second.cardId }, done: 0, canUndo: true });
    await session.undo();
    expect(session.getSnapshot()).toMatchObject({ card: { cardId: first.cardId }, remaining: 2, canUndo: false });
    await session.setCard("bury");
    await session.undo();
    const status = (s: typeof store) => s.getSnapshot().learning.noteCards(first.noteId)[0]?.status;
    expect(status(store)).toBe("new");
    // The log says so too, not only this session.
    await close(store);
    expect(status(await open())).toBe("new");
  });

  it("takes back a card suspended before the learning day ended, past the answers of that day", async () => {
    const { store, advance } = await twoCards();
    const session = await store.actions.learning.startLearning({});
    const { noteId } = session.getSnapshot().card!;
    await session.setCard("suspend");
    await session.answer(3, 1000);
    advance(24 * 60 * 60_000);
    await session.refresh();
    expect(session.getSnapshot()).toMatchObject({ done: 0, canUndo: true });
    await session.undo();
    expect(store.getSnapshot().learning.noteCards(noteId)[0]?.status).toBe("new");
    expect(session.getSnapshot().canUndo).toBe(false);
  });

  it("keeps the choice to go on past the goal when a card suspended before it comes back", async () => {
    const { store, deckId } = await twoCards();
    await store.actions.learning.addNote(deckId, { kind: "basic", front: "Modus", back: "häufigster Wert" });
    await store.actions.learning.setLearningOptions({ dailyGoal: 1 });
    const session = await store.actions.learning.startLearning({});
    await session.setCard("suspend");
    await session.answer(4, 1000);
    expect(session.getSnapshot().checkpoint).toBe(true);
    await session.keepGoing();
    await session.undo();
    await session.undo();
    expect(session.getSnapshot()).toMatchObject({ remaining: 3, canUndo: false });
    await session.answer(4, 1000);
    expect(session.getSnapshot()).toMatchObject({ checkpoint: false, done: 1, remaining: 2 });
  });

  it("practises one module's cards only", async () => {
    const { store } = await twoCards();
    const other = await store.actions.learning.addDeck({ title: "Mathe", moduleCode: "B110" });
    await store.actions.learning.addNote(other, { kind: "basic", front: "a", back: "b" });
    const key = store.getSnapshot().learning.decks.find((row) => row.deck.id === other)!.deck.moduleCode!;
    const session = await store.actions.learning.startLearning({ limitKey: key, practice: true });
    expect(session.getSnapshot()).toMatchObject({ remaining: 1, card: { deckId: other } });
  });

  it("counts a learning step that comes back later today", async () => {
    const { store } = await twoCards();
    await store.actions.learning.setLearningOptions({ learningSteps: [60], newPerModule: 1 });
    const session = await store.actions.learning.startLearning({});
    expect(store.getSnapshot().learning.laterToday).toBe(0);
    await session.answer(1, 1000);
    expect(store.getSnapshot().learning).toMatchObject({ laterToday: 1, due: { learning: 0 } });
  });

  it("brings back the round a check answer was given in, also after going on with the next one", async () => {
    const { store, deckId, advance } = await twoCards();
    const { learning } = store.actions;
    const text = Array.from({ length: 23 }, (_, i) => `Frage ${i} :: Antwort ${i}`).join("\n\n");
    await (await learning.previewImport(deckId, text)).apply();
    await learning.setLearningOptions({ newPerModule: 100 });
    // Always "Einfach" until every card is learnt.
    for (let day = 0; day < 40; day++) {
      const lesson = await learning.startLearning({});
      while (lesson.getSnapshot().card) await lesson.answer(4, 1000);
      lesson.close();
      advance(24 * 3_600_000);
    }
    const session = await learning.startLearning({ check: true });
    const size = session.getSnapshot().remaining;
    expect(size).toBe(20);
    let last = "";
    while (session.getSnapshot().card) {
      last = session.getSnapshot().card!.cardId;
      await session.answer(3, 1000);
    }
    await session.goOn();
    expect(session.getSnapshot()).toMatchObject({ remaining: 5, done: size });
    await session.undo();
    expect(session.getSnapshot()).toMatchObject({ remaining: 1, done: size - 1, card: { cardId: last } });
    await session.undo();
    expect(session.getSnapshot()).toMatchObject({ remaining: 2, done: size - 2 });
  });

  it("sums up a finished session and goes on with new cards the daily limit held back", async () => {
    const { store } = await twoCards();
    await store.actions.learning.setLearningOptions({ newPerModule: 1 });
    const session = await store.actions.learning.startLearning({});
    await session.answer(4, 3000);
    expect(session.getSnapshot()).toMatchObject({
      card: null,
      done: 1,
      more: { kind: "new", count: 1 },
      summary: { answers: 1, correct: 1, timeMs: 3000 },
    });
    await session.goOn();
    expect(session.getSnapshot()).toMatchObject({ done: 1, remaining: 1, more: null });
    await session.answer(4, 1000);
    expect(session.getSnapshot()).toMatchObject({ card: null, done: 2, more: null });
  });

  it("brings one offer's cards for two taps on it", async () => {
    const { store, deckId } = await twoCards();
    const text = Array.from({ length: 28 }, (_, i) => `Frage ${i} :: Antwort ${i}`).join("\n\n");
    await (await store.actions.learning.previewImport(deckId, text)).apply();
    await store.actions.learning.setLearningOptions({ newPerModule: 0, newTotal: 0 });
    const session = await store.actions.learning.startLearning({});
    expect(session.getSnapshot()).toMatchObject({ card: null, more: { kind: "new", count: 10 } });
    await Promise.all([session.goOn(), session.goOn()]);
    expect(session.getSnapshot()).toMatchObject({ remaining: 10 });
  });

  it("names the next day with cards, new ones waiting behind today's limit among them", async () => {
    const { store } = await twoCards();
    await store.actions.learning.setLearningOptions({ newPerModule: 1 });
    const session = await store.actions.learning.startLearning({});
    await session.answer(4, 1000);
    // Nothing is due tomorrow, and still tomorrow brings the second new card.
    expect(store.getSnapshot().learning.stats(null).forecast[1]).toBe(0);
    expect(store.getSnapshot().learning.nextDay()).toEqual({ date: "2026-11-10", count: 1 });
  });
});
