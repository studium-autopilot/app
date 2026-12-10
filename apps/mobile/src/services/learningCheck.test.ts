import { afterEach, describe, expect, it } from "vitest";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { createTestEnvironment } from "./testing/nodeDeps";

const MIN = 60_000;
const DAY = 86_400_000;

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** A store with one deck of two basic cards and a clock the test moves. */
async function twoCards() {
  let now = Date.UTC(2026, 10, 9, 9, 0);
  const env = createTestEnvironment();
  const store = createAppStore({ ...env.deps({ now: () => now }), autoRefresh: false });
  stores.push(store);
  await store.ready;
  const deckId = await store.actions.addDeck({ title: "Statistik", moduleCode: "S110" });
  await (await store.actions.previewImport(deckId, "Mittelwert :: Summe durch n\n\nMedian :: der mittlere Wert")).apply();
  return { store, deckId, advance: (ms: number) => (now += ms) };
}

/**
 * The learning part of the snapshot as of now: the store builds its snapshot after an action, not when the clock moves, so a
 * session is opened (and closed) first.
 */
async function learningNow(store: AppStoreHandle) {
  (await store.actions.startLearning({})).close();
  return store.getSnapshot().learning;
}

/** "Lernen" once a day for `days` days, every card Good, the learning steps waited for. */
async function learnDaily(store: AppStoreHandle, advance: (ms: number) => void, days: number) {
  for (let day = 0; day < days; day++) {
    const session = await store.actions.startLearning({});
    for (let i = 0; i < 20 && (session.getSnapshot().card || session.getSnapshot().waiting); i++) {
      if (session.getSnapshot().card) await session.answer(3, 2000);
      else {
        advance(11 * MIN);
        await session.refresh();
      }
    }
    session.close();
    advance(DAY);
  }
}

describe("Abfragen", () => {
  it("takes learnt cards out of Lernen; a check sends a forgotten one back, and only that one", async () => {
    const { store, deckId, advance } = await twoCards();
    await learnDaily(store, advance, 12);
    const learning = () => store.getSnapshot().learning;
    expect((await learningNow(store)).decks[0]).toMatchObject({ stage: "learnt", learntCount: 2 });

    // A month later Lernen has nothing, and the check asks both cards.
    advance(30 * DAY);
    expect((await learningNow(store)).due).toMatchObject({ new: 0, review: 0, learning: 0 });
    expect(learning().check(null)).toMatchObject({ learnt: 2, open: 2 });
    expect(learning().check({ limitKey: "S110" }).open).toBe(2);

    const check = await store.actions.startLearning({ check: true, deckId });
    expect(check.getSnapshot()).toMatchObject({ mode: "check", done: 0, remaining: 2, preview: null });
    const forgotten = check.getSnapshot().card!.noteId;
    await check.answer(1, 3000);
    await check.answer(3, 3000);
    expect(check.getSnapshot()).toMatchObject({ card: null, done: 2, remaining: 0, forgotten: 1 });

    expect(learning().decks[0]).toMatchObject({ stage: "learning", learntCount: 1 });
    expect(learning().due.learning).toBe(1);
    expect(learning().noteCards(forgotten)[0]).toMatchObject({ learnt: false, status: "learning", lapses: 1 });
    // Both were asked today: a second check has nothing left.
    expect(learning().check(null)).toMatchObject({ learnt: 1, open: 0 });
  });

  it("takes back the last answer, and the card is asked again", async () => {
    const { store, advance } = await twoCards();
    await learnDaily(store, advance, 12);
    advance(30 * DAY);
    const check = await store.actions.startLearning({ check: true });
    const first = check.getSnapshot().card!.cardId;
    await check.answer(1, 3000);
    expect(store.getSnapshot().learning.decks[0]!.stage).toBe("learning");
    await check.undo();
    expect(check.getSnapshot()).toMatchObject({ card: { cardId: first }, done: 0, remaining: 2, forgotten: 0 });
    expect(store.getSnapshot().learning.decks[0]!.stage).toBe("learnt");
  });

  it("brings a card not learnt yet back a week after its last review at the latest", async () => {
    const { store, advance } = await twoCards();
    await learnDaily(store, advance, 1);
    // Day 2: the first review gives FSRS's interval of about 11 days; Lernen brings it after a week.
    advance(DAY);
    await learnDaily(store, advance, 1);
    advance(5 * DAY);
    expect((await learningNow(store)).due.review).toBe(0);
    advance(DAY);
    expect((await learningNow(store)).due.review).toBe(2);
  });
});
