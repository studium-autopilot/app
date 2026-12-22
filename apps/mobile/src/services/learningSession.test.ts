import { afterEach, describe, expect, it } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { createTestEnvironment } from "./testing/nodeDeps";

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** A restart: the store closes before the test's end. */
async function close(store: AppStoreHandle) {
  stores.splice(stores.indexOf(store), 1);
  await store.close();
}

/** A store with one deck of two basic cards and a clock the test moves. */
async function twoCards() {
  let now = Date.UTC(2026, 10, 9, 9, 0);
  const clock = { now: () => now };
  const env = createTestEnvironment();
  const open = async () => {
    const opened = createAppStore({ ...env.deps(clock), autoRefresh: false });
    stores.push(opened);
    await opened.ready;
    return opened;
  };
  const store = await open();
  const deckId = await store.actions.learning.addDeck({ title: "Statistik", moduleCode: "S110" });
  await (
    await store.actions.learning.previewImport(deckId, "Mittelwert :: Summe durch n\n\nMedian :: der mittlere Wert")
  ).apply();
  return { store, env, open, deckId, advance: (ms: number) => (now += ms) };
}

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
});
