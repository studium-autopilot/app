import { afterEach, describe, expect, it } from "vitest";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { createTestEnvironment } from "./testing/nodeDeps";

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

const cardText = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${prefix} ${i + 1} :: Antwort ${i + 1}`).join("\n\n");

/** One store with a clock the test moves; `open` starts it again on the same data, as a restart does. */
async function setup() {
  let now = Date.UTC(2026, 10, 9, 9, 0);
  const env = createTestEnvironment();
  const open = async () => {
    const store = createAppStore({ ...env.deps({ now: () => now }), autoRefresh: false });
    stores.push(store);
    await store.ready;
    return store;
  };
  const store = await open();
  const addDeck = async (title: string, moduleCode: string | null, text: string) => {
    const deckId = await store.actions.addDeck({ title, moduleCode });
    await (await store.actions.previewImport(deckId, text)).apply();
    return deckId;
  };
  return { store, open, addDeck, advance: (ms: number) => (now += ms) };
}

describe("card actions", () => {
  it("renames, moves and pauses a deck; a deleted deck takes its cards, and a re-import brings back their history", async () => {
    const { store, addDeck } = await setup();
    const text = "Varianz :: mittlere quadratische Abweichung ^k0var01\n\nMedian :: der mittlere Wert ^k0med01";
    const deckId = await addDeck("Statistik", "S110", text);
    const row = () => store.getSnapshot().learning.decks.find((d) => d.deck.id === deckId);
    await store.actions.updateDeck(deckId, { title: "  Statistik I  ", moduleCode: "S100" });
    expect(row()?.deck).toMatchObject({ title: "Statistik I", moduleCode: "S100", paused: false });
    await store.actions.updateDeck(deckId, { paused: true });
    expect(row()).toMatchObject({ newCount: 0, cardCount: 2 });

    await store.actions.updateDeck(deckId, { paused: false });
    await (await store.actions.startLearning({ deckId })).answer(4, 3000);
    await store.actions.deleteDeck(deckId);
    expect(store.getSnapshot().learning.decks).toEqual([]);
    expect(store.getSnapshot().learning.notes(deckId)).toEqual([]);

    const again = await addDeck("Statistik", "S110", text);
    const [rated] = store.getSnapshot().learning.noteCards("k0var01");
    expect(rated).toMatchObject({ status: "scheduled", reviews: [{ rating: 4 }] });
    expect(store.getSnapshot().learning.decks.find((d) => d.deck.id === again)?.newCount).toBe(1);
  });

  // Philip, 24.11.: a tap on a module row made its deck, and going back left the empty deck behind.
  it("discards a deck made in one tap once it is left without a card, and keeps one with a card", async () => {
    const { store, addDeck } = await setup();
    const decks = () => store.getSnapshot().learning.decks.map((d) => d.deck.title);
    const stray = await store.actions.addDeck({ title: "Mikro", moduleCode: "E210" });
    await store.actions.discardEmptyDeck(stray);
    expect(decks()).toEqual([]);

    const kept = await addDeck("Statistik", "S110", "Varianz :: Abweichung ^k0var01");
    await store.actions.discardEmptyDeck(kept);
    await store.actions.discardEmptyDeck(stray);
    expect(decks()).toEqual(["Statistik"]);
  });

  it("suspends, resumes, resets and buries a card", async () => {
    const { store, addDeck, advance } = await setup();
    await addDeck("Statistik", "S110", "Varianz :: Abweichung ^k0var01\n\nMedian :: Mitte ^k0med01");
    const card = () => store.getSnapshot().learning.noteCards("k0var01")[0];
    const newCount = () => store.getSnapshot().learning.due.new;

    await store.actions.setCard("k0var01", "suspend");
    expect([card()?.status, newCount()]).toEqual(["suspended", 1]);
    await store.actions.setCard("k0var01", "unsuspend");
    expect([card()?.status, newCount()]).toEqual(["new", 2]);

    const session = await store.actions.startLearning({});
    expect(session.getSnapshot().card?.cardId).toBe("k0var01");
    await session.answer(4, 2000);
    expect(card()).toMatchObject({ status: "scheduled", reviews: [{ rating: 4 }] });
    await store.actions.setCard("k0var01", "reset");
    expect(card()?.status).toBe("new");

    await store.actions.setCard("k0med01", "bury");
    expect(store.getSnapshot().learning.noteCards("k0med01")[0]?.status).toBe("buried");
    // The next learning day it is back (any change rebuilds the snapshot).
    advance(24 * 3_600_000);
    await store.actions.updateDeck(store.getSnapshot().learning.decks[0]!.deck.id, {});
    expect(store.getSnapshot().learning.noteCards("k0med01")[0]?.status).toBe("new");
  });

  it("frees ten more new cards for today, also after a restart, and none tomorrow", async () => {
    const { store, open, addDeck, advance } = await setup();
    await addDeck("Mikro", "E210", cardText("Begriff", 35));
    expect(store.getSnapshot().learning.due).toMatchObject({ new: 20, heldBack: 15 });
    expect(await store.actions.moreNewCards()).toBe(10);
    expect(store.getSnapshot().learning.due).toMatchObject({ new: 30, heldBack: 5 });
    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const restarted = await open();
    expect(restarted.getSnapshot().learning.due).toMatchObject({ new: 30, heldBack: 5 });
    expect(await restarted.actions.moreNewCards()).toBe(5);
    advance(24 * 3_600_000);
    await restarted.actions.updateDeck(restarted.getSnapshot().learning.decks[0]!.deck.id, {});
    expect(restarted.getSnapshot().learning.due).toMatchObject({ new: 20, heldBack: 15 });
  });

  it("practises only the cards ever rated Again, or one chapter", async () => {
    const { store, addDeck } = await setup();
    const deckId = await addDeck("Statistik", "S110", "# Lage\n\nMittelwert :: Summe durch n\n\n# Streuung\n\nVarianz :: Abweichung");
    const session = await store.actions.startLearning({ deckId });
    const failed = session.getSnapshot().card?.cardId;
    await session.answer(1, 2000);
    await session.answer(4, 2000);
    const failedOnly = await store.actions.startLearning({ deckId, practice: true, only: "failed" });
    expect([failedOnly.getSnapshot().card?.cardId, failedOnly.getSnapshot().remaining]).toEqual([failed, 1]);
    const chapter = await store.actions.startLearning({ deckId, practice: true, chapter: "Streuung" });
    expect(chapter.getSnapshot().card?.face).toMatchObject({ kind: "text", prompt: "Varianz" });
    expect(chapter.getSnapshot().remaining).toBe(1);
  });
});
