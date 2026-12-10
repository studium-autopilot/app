/**
 * A deck an assistant sent, from consent 4 (Philip, 25.11.2026: no Übernehmen): it comes in on its own after a listing, from a
 * confirmed connection only, once, as a new deck with fresh ids, and the line atop Karteikarten names it with Rückgängig and OK.
 * Below consent 4 it waits for Übernehmen (`appStore.sentDecks.test.ts`).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { WEB_DECK, WEB_DECK_ID } from "../native/webConnector";
import { DECK_CHECK_AFTER_MS } from "../services/connector/decks";
import type { AppStoreHandle } from "./appStore";
import { closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

const DECK_ROUTE = `/v1/deck/${WEB_DECK_ID}`;
const sentDecks = (store: AppStoreHandle) => store.getSnapshot().learning.decks.filter((row) => row.deck.title === WEB_DECK.title);

describe("a deck an assistant sent, from consent 4", () => {
  it("comes in on its own from a confirmed connection as a new deck, deleted on the server, and the line names it", async () => {
    const { store, server } = await linked("deck");
    const before = store.getSnapshot().learning.decks.length;
    await store.actions.checkSentDecks();
    const [row] = sentDecks(store);
    expect(row?.deck).toMatchObject({ title: WEB_DECK.title, moduleCode: "S100", paused: false });
    expect(row?.cardCount).toBe(8);
    expect(store.getSnapshot().learning.decks).toHaveLength(before + 1);
    expect(server.routes()).toContain(`DELETE ${DECK_ROUTE}`);
    // No row waits for Übernehmen.
    expect(store.getSnapshot().connector.decks).toEqual([]);
    expect(store.getSnapshot().deckArrivals).toMatchObject([{ id: WEB_DECK_ID, from: { client: "claude.ai" }, deckId: row?.deck.id, title: WEB_DECK.title, cards: 8 }]);
  });

  it("comes in after any listing, not only on Karteikarten", async () => {
    const { store } = await linked("deck");
    await store.actions.refreshConnections();
    expect(sentDecks(store)).toHaveLength(1);
  });

  it("Rückgängig removes the deck and the line; OK keeps the deck", async () => {
    const undone = await linked("deck");
    await undone.store.actions.checkSentDecks();
    expect(await undone.store.actions.undoDeckArrivals()).toBe(1);
    expect(sentDecks(undone.store)).toEqual([]);
    expect(undone.store.getSnapshot().deckArrivals).toEqual([]);

    const kept = await linked("deck");
    await kept.store.actions.checkSentDecks();
    await kept.store.actions.dismissDeckArrivals();
    expect(sentDecks(kept.store)).toHaveLength(1);
    expect(kept.store.getSnapshot().deckArrivals).toEqual([]);
  });

  it("from a new connection waits until the student says it was them", async () => {
    const { store, advance } = await linked("deck-new");
    await store.actions.checkSentDecks();
    expect(sentDecks(store)).toEqual([]);
    await store.actions.confirmConnection("grant-chatgpt.com");
    advance(DECK_CHECK_AFTER_MS);
    await store.actions.checkSentDecks();
    expect(sentDecks(store)).toHaveLength(1);
    expect(store.getSnapshot().deckArrivals[0]?.from).toMatchObject({ client: "chatgpt.com" });
  });

  it("that doesn't open adds nothing, is deleted, and the line says so", async () => {
    const { store, server } = await linked("deck-broken");
    const before = store.getSnapshot().learning.decks.length;
    await store.actions.checkSentDecks();
    expect(store.getSnapshot().learning.decks).toHaveLength(before);
    expect(server.routes()).toContain(`DELETE ${DECK_ROUTE}`);
    expect(store.getSnapshot().deckArrivals).toMatchObject([{ id: WEB_DECK_ID, deckId: null, cards: 0 }]);
  });

  it("comes in once, also after a restart and another listing", async () => {
    const first = await linked("deck");
    await first.store.actions.checkSentDecks();
    await closeStore(first.store);
    const again = await open({ env: first.env, server: first.server });
    await again.store.actions.refreshConnections();
    await again.store.actions.checkSentDecks();
    expect(sentDecks(again.store)).toHaveLength(1);
    expect(again.store.getSnapshot().deckArrivals).toHaveLength(1);
  });
});
