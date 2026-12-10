/**
 * A deck an assistant sent is imported once at most, whatever runs at the same time and wherever the app is killed: the done mark
 * (`decksDone`) is claimed before Übernehmen waits, written in its transaction, set by Verwerfen too, and kept until a listing
 * asked for after the deck was done doesn't name it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppHttp } from "@studium-autopilot/connector/client";
import type { Clock } from "@studium-autopilot/core";
import type { SqlParams } from "../data/db";
import { openNodeDb } from "../data/testing/nodeDb";
import { WEB_DECK, WEB_DECK_ID } from "../native/webConnector";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { atConsent, closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, NOON, open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

const titled = (store: AppStoreHandle) => store.getSnapshot().learning.decks.filter((row) => row.deck.title === WEB_DECK.title).length;
const offered = (store: AppStoreHandle) => store.getSnapshot().connector.decks.length;

/** The connector's device value a statement writes, if it writes one. */
function connectorWrite(sql: string, params: SqlParams): { decksDone: string[] } | null {
  if (!sql.includes("device_value") || params[0] !== "connector" || typeof params[1] !== "string") return null;
  return JSON.parse(params[1]) as { decksDone: string[] };
}

/** Linked with the deck waiting and fetched once, then closed: a test opens the same install again on its own terms. */
async function installWithDeck() {
  // Under consent 3, where the deck waits for Übernehmen.
  const first = await atConsent(await linked("deck"), 3);
  await first.store.actions.checkSentDecks();
  await closeStore(first.store);
  return first;
}

/** The install opened again, with `http` in front of the stand-in and `alive` asked before every statement (`openNodeDb`). */
async function reopen(first: Awaited<ReturnType<typeof installWithDeck>>, http: AppHttp, alive: (sql: string, params: SqlParams) => boolean = () => true) {
  const clock: Clock = { now: () => NOON };
  const store = createAppStore({ ...first.env.deps(clock), connector: { ...first.server.deps, http }, openDb: async () => openNodeDb(first.env.dbPath, alive) });
  await store.ready;
  return store;
}

/**
 * Listings whose answers the server already sent but that arrive only when `deliver` is called, oldest first; `hold(n)` holds the
 * next n. `beforeDeck` makes each the answer of a moment before the assistant sent the deck (no deck listed). `failDelete` makes
 * every `DELETE` go unanswered (offline).
 */
function heldListing(first: Awaited<ReturnType<typeof installWithDeck>>, { beforeDeck = false } = {}) {
  const waiting: (() => void)[] = [];
  let holds = 0;
  let failDelete = false;
  const http: AppHttp = async (request) => {
    if (failDelete && request.method === "DELETE") return null;
    const answer = await first.server.deps.http(request);
    if (holds > 0 && answer && request.method === "GET" && request.url.endsWith("/v1/link")) {
      holds -= 1;
      await new Promise<void>((resolve) => waiting.push(resolve));
      if (beforeDeck) return { ...answer, body: JSON.stringify({ ...(JSON.parse(answer.body) as object), decks: [] }) };
    }
    return answer;
  };
  return {
    http,
    hold: (n = 1) => void (holds += n),
    deliver: () => waiting.shift()?.(),
    failDelete: (fail: boolean) => void (failDelete = fail),
  };
}

describe("a sent deck taken once at most", () => {
  it("stays done when a listing lands while Übernehmen writes, its DELETE fails and the app restarts", async () => {
    const first = await installWithDeck();
    let release: () => void = () => undefined;
    let gate: Promise<void> | null = null;
    let armed = false;
    let deleteFails = false;
    const http: AppHttp = async (request) => {
      if (request.method === "GET" && request.url.endsWith("/v1/link") && gate) await gate;
      if (request.method === "DELETE" && request.url.includes("/v1/deck/") && deleteFails) return null;
      return first.server.deps.http(request);
    };
    // The listing is released the moment Übernehmen's transaction begins, so it is heard while the transaction writes. After the
    // commit the listing's write lands; should a second connector write follow while Übernehmen runs (`finishDeck` marking the
    // deck done again, because the listing's write had dropped the mark), the app is killed right there: the done mark must
    // already be on disk with the listing's write, as it is when it is set in memory before the transaction.
    let kill: () => void = () => undefined;
    const killed = new Promise<"killed">((resolve) => (kill = () => resolve("killed")));
    let taking = false;
    let writesAfterCommit = -1;
    const store = await reopen(first, http, (sql, params) => {
      if (armed && sql === "BEGIN IMMEDIATE") {
        armed = false;
        release();
      }
      if (taking && sql === "COMMIT") writesAfterCommit = 0;
      if (!taking || writesAfterCommit < 0 || !connectorWrite(sql, params)) return true;
      writesAfterCommit += 1;
      if (writesAfterCommit === 1) return true;
      kill();
      return false;
    });
    await store.actions.checkSentDecks();
    expect(offered(store)).toBe(1);
    gate = new Promise<void>((resolve) => (release = resolve));
    const refresh = store.actions.refreshConnections();
    await new Promise((settle) => setTimeout(settle, 50));
    armed = true;
    deleteFails = true;
    taking = true;
    const outcome = await Promise.race([store.actions.takeSentDeck(WEB_DECK_ID, null), killed]);
    taking = false;
    if (outcome !== "killed") {
      expect(outcome).not.toBeNull();
      await refresh;
      gate = null;
      expect(titled(store)).toBe(1);
      // What the listing brought stays in memory too: the connections it named, the contact it was.
      expect(store.getSnapshot().connector.connections.map((connection) => connection.client)).toEqual(["claude.ai", "chatgpt.com"]);
      await store.close();
    }
    // The server still lists the deck: its DELETE never arrived.
    const again = await open({ env: first.env, server: first.server });
    await again.store.actions.checkSentDecks();
    expect(offered(again.store)).toBe(0);
    expect(await again.store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
    expect(titled(again.store)).toBe(1);
  });

  it("makes one deck of two Übernehmen at once (a double tap before the button greys)", async () => {
    const { store } = await atConsent(await linked("deck"), 3);
    await store.actions.checkSentDecks();
    const results = await Promise.all([store.actions.takeSentDeck(WEB_DECK_ID, null), store.actions.takeSentDeck(WEB_DECK_ID, null)]);
    expect(results.filter((result) => result !== null)).toHaveLength(1);
    expect(titled(store)).toBe(1);
  });

  it("is imported or offered after a kill where Übernehmen writes the done mark, never both", async () => {
    const first = await installWithDeck();
    let kill: () => void = () => undefined;
    const killed = new Promise<void>((resolve) => (kill = resolve));
    let dead = false;
    // Never closed, as a killed app: the database dies at the first write that marks the deck done.
    const dying = await reopen(first, first.server.deps.http, (sql, params) => {
      if (!dead && !connectorWrite(sql, params)?.decksDone.includes(WEB_DECK_ID)) return true;
      dead = true;
      kill();
      return false;
    });
    await dying.actions.checkSentDecks();
    void dying.actions.takeSentDeck(WEB_DECK_ID, null);
    await killed;
    const { store } = await open({ env: first.env, server: first.server });
    await store.actions.checkSentDecks();
    expect([titled(store), offered(store)]).toEqual([0, 1]);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).not.toBeNull();
    expect(titled(store)).toBe(1);
  });

  it("isn't offered again after Verwerfen offline while a listing still names it, after a restart too", async () => {
    const { store, server, env } = await atConsent(await linked("deck"), 3);
    await store.actions.checkSentDecks();
    server.net.offline = true;
    await store.actions.discardSentDeck(WEB_DECK_ID);
    server.net.offline = false;
    await store.actions.refreshConnections();
    expect(offered(store)).toBe(0);
    await closeStore(store);
    const again = await open({ env, server });
    await again.store.actions.refreshConnections();
    expect(offered(again.store)).toBe(0);
  });

  it("isn't offered again by a listing the server sent before the DELETE and that arrives after it", async () => {
    const first = await installWithDeck();
    const listing = heldListing(first);
    const store = await reopen(first, listing.http);
    await store.actions.checkSentDecks();
    listing.hold();
    const refresh = store.actions.refreshConnections();
    await new Promise((settle) => setTimeout(settle, 50));
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).not.toBeNull();
    expect(first.server.routes().at(-1)).toBe(`DELETE /v1/deck/${WEB_DECK_ID}`);
    listing.deliver();
    await refresh;
    expect(offered(store)).toBe(0);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
    expect(titled(store)).toBe(1);
    await store.close();
  });

  it("stays done when a listing from before the deck came arrives after Übernehmen whose DELETE failed", async () => {
    const first = await installWithDeck();
    const listing = heldListing(first, { beforeDeck: true });
    const store = await reopen(first, listing.http);
    await store.actions.checkSentDecks();
    expect(offered(store)).toBe(1);
    listing.hold();
    const stale = store.actions.refreshConnections();
    await new Promise((settle) => setTimeout(settle, 50));
    listing.failDelete(true);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).not.toBeNull();
    listing.deliver();
    await stale;
    listing.failDelete(false);
    await store.actions.refreshConnections();
    await store.actions.checkSentDecks();
    expect(offered(store)).toBe(0);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
    expect(titled(store)).toBe(1);
    await store.close();
  });

  it("stays done when two listings from before the deck came arrive after Übernehmen whose DELETE failed", async () => {
    const first = await installWithDeck();
    const listing = heldListing(first, { beforeDeck: true });
    const store = await reopen(first, listing.http);
    await store.actions.checkSentDecks();
    expect(offered(store)).toBe(1);
    listing.hold(2);
    const staleA = store.actions.refreshConnections();
    const staleB = store.actions.refreshConnections();
    await new Promise((settle) => setTimeout(settle, 50));
    listing.failDelete(true);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).not.toBeNull();
    // Each stale answer is heard on its own; both were asked for before the deck was done, so neither may drop its id.
    listing.deliver();
    await staleA;
    listing.deliver();
    await staleB;
    listing.failDelete(false);
    await store.actions.refreshConnections();
    await store.actions.checkSentDecks();
    expect(offered(store)).toBe(0);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
    expect(titled(store)).toBe(1);
    await store.close();
  });

  it("stays done when two listings from before the deck came arrive after Verwerfen whose DELETE failed", async () => {
    const first = await installWithDeck();
    const listing = heldListing(first, { beforeDeck: true });
    const store = await reopen(first, listing.http);
    await store.actions.checkSentDecks();
    listing.hold(2);
    const staleA = store.actions.refreshConnections();
    const staleB = store.actions.refreshConnections();
    await new Promise((settle) => setTimeout(settle, 50));
    listing.failDelete(true);
    await store.actions.discardSentDeck(WEB_DECK_ID);
    listing.deliver();
    await staleA;
    listing.deliver();
    await staleB;
    listing.failDelete(false);
    await store.actions.refreshConnections();
    await store.actions.checkSentDecks();
    expect(offered(store)).toBe(0);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
    expect(titled(store)).toBe(0);
    await store.close();
  });

  it("is offered again after an Übernehmen that failed, and the retry makes one deck", async () => {
    const first = await installWithDeck();
    let fail = true;
    const store = await reopen(first, first.server.deps.http, (sql, params) => {
      // The first note's write fails (an I/O error), inside the transaction: it rolls back.
      if (fail && sql.includes("user_row") && JSON.stringify(params).includes("Lagrange")) {
        fail = false;
        throw new Error("disk I/O error");
      }
      return true;
    });
    await store.actions.checkSentDecks();
    await expect(store.actions.takeSentDeck(WEB_DECK_ID, null)).rejects.toThrow("disk I/O error");
    expect(offered(store)).toBe(1);
    expect(titled(store)).toBe(0);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).not.toBeNull();
    expect(titled(store)).toBe(1);
    await store.close();
  });
});
