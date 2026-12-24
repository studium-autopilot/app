/** Decks an assistant sent that came in on their own, many of them: their records in the database, and Rückgängig. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import type { DeckArrival } from "./deckArrivals";
import { closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, NOON, open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const HOUR = 3_600_000;
type Store = Awaited<ReturnType<typeof open>>["store"];
const deckIds = (store: Store) => store.getSnapshot().learning.decks.map((row) => row.deck.id);

/** A linked device with `count` decks that came one an hour, stored as every version since consent 4 stores them, reopened. */
async function withArrived(count: number) {
  const opened = await linked("deck-new");
  const own = deckIds(opened.store);
  const records: DeckArrival[] = [];
  for (let i = 0; i < count; i++) {
    const deckId = await opened.store.actions.learning.addDeck({ title: `Stapel ${i}`, moduleCode: null });
    const at = NOON - (i + 1) * HOUR;
    const from = { client: "claude.ai", kind: "web" } as const;
    records.push({ id: `sent${i}`, from, sent: at, arrivedAt: at, deckId, title: `Stapel ${i}`, cards: 0 });
  }
  await closeStore(opened.store);
  const db = openNodeDb(opened.env.dbPath);
  await db.run("INSERT OR REPLACE INTO device_value (key, value) VALUES ('deckArrivals', ?)", [
    JSON.stringify(records),
  ]);
  await db.close();
  // Runs once inside the transaction that adds a sent deck, which draws the new deck's id there.
  const inArrival: { run: (() => void) | null } = { run: null };
  const random = () => {
    const { run } = inArrival;
    inArrival.run = null;
    run?.();
    return Math.random();
  };
  const again = await open({ env: opened.env, server: opened.server, deps: { random } });
  /** "Ja" to chatgpt.com, whose deck waited for it: it comes in on its own. */
  const oneMore = async () => {
    await again.store.actions.connector.confirmConnection("grant-chatgpt.com");
    await again.store.actions.connector.refreshConnections();
    await vi.waitFor(() => expect(again.server.routes()).toContain("DELETE /v1/deck/deckWeb000000000000000"));
  };
  return { ...again, own, records, oneMore, inArrival };
}

describe("many decks from an assistant", () => {
  it("keeps Rückgängig for the oldest when another comes, and takes all of them back at once", async () => {
    const { store, own, records, oneMore } = await withArrived(30);
    expect(store.getSnapshot().deckArrivals).toEqual(records);
    await oneMore();
    expect(store.getSnapshot().deckArrivals.map((one) => one.id)).toEqual([
      "deckWeb000000000000000",
      ...records.map((one) => one.id),
    ]);
    expect(deckIds(store)).toHaveLength(own.length + 31);
    expect(await store.actions.connector.undoDeckArrivals()).toBe(31);
    expect(deckIds(store)).toEqual(own);
    expect(store.getSnapshot().deckArrivals).toEqual([]);
  });

  it("never leaves a deck that comes in during Rückgängig without its own", async () => {
    const { store, own, records, oneMore, inArrival } = await withArrived(30);
    let undo: Promise<number> | null = null;
    inArrival.run = () => void (undo = store.actions.connector.undoDeckArrivals());
    await oneMore();
    const removed = (await undo) ?? 0;
    const left = store.getSnapshot().deckArrivals;
    expect(deckIds(store).filter((id) => !own.includes(id))).toEqual(left.map((one) => one.deckId));
    expect(removed + left.length).toBe(records.length + 1);
  });
});
