import { afterEach, describe, expect, it, vi } from "vitest";
import { DECKS_HEADER, type AppHttp } from "@studium-autopilot/connector/client";
import type { Clock } from "@studium-autopilot/core";
import { openNodeDb } from "../data/testing/nodeDb";
import { WEB_DECK, WEB_DECK_ID } from "../native/webConnector";
import { DECK_CHECK_AFTER_MS } from "../services/connector/decks";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { atConsent, closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, MINUTE, NOON, open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

const DECK_ROUTE = `/v1/deck/${WEB_DECK_ID}`;
const noteIds = (store: AppStoreHandle) => new Set(store.getSnapshot().learning.decks.flatMap((row) => store.getSnapshot().learning.notes(row.deck.id).map((note) => note.id)));

/**
 * Linked under consent 3, where a sent deck waits for Übernehmen, with the stand-in's deck waiting, and Karteikarten opened once:
 * the deck fetched and opened. From consent 4 it comes in on its own (`appStore.deckArrivals.test.ts`).
 */
async function withDeck(start: "deck" | "deck-broken" = "deck") {
  const opened = await atConsent(await linked(start), 3);
  await opened.store.actions.checkSentDecks();
  return opened;
}

describe("a deck an assistant sent", () => {
  it("shows from a confirmed connection, opened on this device and held in memory only", async () => {
    const { store, server, env } = await withDeck();
    const [row] = store.getSnapshot().connector.decks;
    expect(row).toMatchObject({ id: WEB_DECK_ID, connection: { client: "claude.ai" }, opened: { title: WEB_DECK.title, module: "S100", cards: 8 } });
    expect(server.routes()).toContain(`GET ${DECK_ROUTE}`);
    // Its K is only the app's: nothing of the deck is stored on the device.
    const stored = JSON.stringify(await openNodeDb(env.dbPath).all("SELECT value FROM device_value", []));
    expect(stored).not.toContain("Lagrange");
    expect(store.getSnapshot().learning.decks.some((deck) => deck.deck.title === WEB_DECK.title)).toBe(false);
  });

  it("Übernehmen writes a new deck and its notes, all with ids never used, and touches no other note", async () => {
    const { store, server } = await withDeck();
    const before = store.getSnapshot().learning;
    const [someNote] = before.notes(before.decks[0]?.deck.id ?? "");
    await store.actions.deleteNote(someNote?.id ?? "");
    const used = new Set([...noteIds(store), someNote?.id ?? ""]);
    const decksBefore = before.decks.map((row) => row.deck.id);
    const deckId = await store.actions.takeSentDeck(WEB_DECK_ID, "S100");
    const after = store.getSnapshot();
    expect(deckId).not.toBeNull();
    expect(decksBefore).not.toContain(deckId);
    const notes = after.learning.notes(deckId ?? "");
    expect(notes.map((note) => [note.kind, note.front, note.chapter])).toEqual(WEB_DECK.notes.map(([kind, front, , chapter]) => [kind, front, chapter === null ? null : WEB_DECK.chapters[chapter]]));
    expect(notes.filter((note) => used.has(note.id))).toEqual([]);
    expect(new Set(notes.map((note) => note.id)).size).toBe(notes.length);
    expect(after.learning.decks.find((row) => row.deck.id === deckId)?.deck).toMatchObject({ title: WEB_DECK.title, moduleCode: "S100" });
    // Every other deck as it was.
    expect(after.learning.decks.filter((row) => row.deck.id !== deckId).map((row) => row.deck.id)).toEqual(decksBefore);
    expect(after.connector.decks).toEqual([]);
    expect(server.routes().at(-1)).toBe(`DELETE ${DECK_ROUTE}`);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, "S100")).toBeNull();
  });

  it("files the new deck under the deck's own module only, never one the screen passed instead", async () => {
    const { store } = await withDeck();
    // The deck names S100: B180, whether the student has it or not, isn't the deck's.
    const deckId = await store.actions.takeSentDeck(WEB_DECK_ID, "B180");
    expect(store.getSnapshot().learning.decks.find((row) => row.deck.id === deckId)?.deck.moduleCode).toBeNull();
  });

  it("keeps all of it or none when the app is killed while Übernehmen writes, and is offered again then", async () => {
    const first = await withDeck();
    const decksBefore = first.store.getSnapshot().learning.decks.map((row) => row.deck.id);
    let notesWritten = 0;
    let kill: () => void = () => undefined;
    const killed = new Promise<void>((resolve) => (kill = resolve));
    const clock: Clock = { now: () => NOON };
    await closeStore(first.store);
    // The same install opened again with a database that dies after the third of the deck's notes; never closed, as a killed app.
    const dying = createAppStore({
      ...first.env.deps(clock),
      connector: first.server.deps,
      openDb: async () =>
        openNodeDb(first.env.dbPath, (sql, params) => {
          if (sql.includes("user_row") && params.includes("note") && JSON.stringify(params).includes("Lagrange")) notesWritten += 1;
          if (notesWritten < 3) return true;
          kill();
          return false;
        }),
    });
    await dying.ready;
    await dying.actions.checkSentDecks();
    void dying.actions.takeSentDeck(WEB_DECK_ID, "S100");
    await killed;
    const { store } = await open({ env: first.env, server: first.server });
    expect(store.getSnapshot().learning.decks.some((row) => row.deck.title === WEB_DECK.title)).toBe(false);
    expect(store.getSnapshot().learning.decks.map((row) => row.deck.id)).toEqual(decksBefore);
    await store.actions.checkSentDecks();
    expect(store.getSnapshot().connector.decks).toHaveLength(1);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, "S100")).not.toBeNull();
    expect(store.getSnapshot().learning.decks.filter((row) => row.deck.title === WEB_DECK.title)).toHaveLength(1);
  });

  it("isn't offered again once taken while its delete waits, after a restart too, and the delete goes when the server answers", async () => {
    const { store, server, env } = await withDeck();
    server.net.offline = true;
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).not.toBeNull();
    expect(store.getSnapshot().connector.decks).toEqual([]);
    server.net.offline = false;
    // The server still lists it: the DELETE never reached it.
    await store.actions.refreshConnections();
    expect(server.routes().filter((route) => route === "GET /v1/link").length).toBeGreaterThan(0);
    expect(store.getSnapshot().connector.decks).toEqual([]);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
    await closeStore(store);
    const again = await open({ env, server });
    await again.store.actions.refreshConnections();
    expect(again.store.getSnapshot().connector.decks).toEqual([]);
    await again.store.actions.checkSentDecks();
    expect(server.routes().filter((route) => route === `DELETE ${DECK_ROUTE}`)).toHaveLength(1);
    expect(again.store.getSnapshot().learning.decks.filter((row) => row.deck.title === WEB_DECK.title)).toHaveLength(1);
    await again.store.actions.refreshConnections();
    expect(again.store.getSnapshot().connector.decks).toEqual([]);
  });

  it("Verwerfen deletes it on the server and adds nothing", async () => {
    const { store, server } = await withDeck();
    const decks = store.getSnapshot().learning.decks.length;
    await store.actions.discardSentDeck(WEB_DECK_ID);
    expect(server.routes().at(-1)).toBe(`DELETE ${DECK_ROUTE}`);
    expect(store.getSnapshot().connector.decks).toEqual([]);
    expect(store.getSnapshot().learning.decks).toHaveLength(decks);
  });

  it("asks the server on Karteikarten only when its last word is a minute old", async () => {
    const { store, server, advance } = await withDeck();
    const looks = () => server.routes().filter((route) => route === "GET /v1/link").length;
    const before = looks();
    advance(DECK_CHECK_AFTER_MS - MINUTE);
    await store.actions.checkSentDecks();
    expect(looks()).toBe(before);
    advance(MINUTE);
    await store.actions.checkSentDecks();
    expect(looks()).toBe(before + 1);
  });

  // Philip, 24.11.: a deck sent just after an upload stayed hidden on Karteikarten for minutes.
  it("asks the server again on Karteikarten a minute after its last word", async () => {
    const { store, server, advance } = await withDeck();
    const looks = () => server.routes().filter((route) => route === "GET /v1/link").length;
    const before = looks();
    advance(MINUTE);
    await store.actions.checkSentDecks();
    expect(looks()).toBe(before + 1);
  });
});

describe("a sent deck and the connections", () => {
  it("goes with Trennen of the connection that sent it, and stays with Trennen of another", async () => {
    const { store } = await withDeck();
    expect(await store.actions.endConnection("grant-chatgpt.com")).toBe(true);
    expect(store.getSnapshot().connector.decks).toMatchObject([{ id: WEB_DECK_ID, opened: { title: WEB_DECK.title } }]);
    expect(await store.actions.endConnection("grant-claude.ai")).toBe(true);
    expect(store.getSnapshot().connector.decks).toEqual([]);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
  });

  it("goes with Alle trennen und löschen", async () => {
    const { store } = await withDeck();
    await store.actions.disconnectAll();
    expect(store.getSnapshot().connector.decks).toEqual([]);
  });

  it("from a new connection waits until the student says it was them, and never shows after Nein, trennen", async () => {
    const yes = await atConsent(await linked("deck-new"), 3);
    await yes.store.actions.checkSentDecks();
    expect(yes.store.getSnapshot().connector.decks).toEqual([]);
    await yes.store.actions.confirmConnection("grant-chatgpt.com");
    await yes.store.actions.checkSentDecks();
    expect(yes.store.getSnapshot().connector.decks).toMatchObject([{ connection: { client: "chatgpt.com" }, opened: { title: WEB_DECK.title } }]);
    const no = await atConsent(await linked("deck-new"), 3);
    expect(await no.store.actions.endConnection("grant-chatgpt.com")).toBe(true);
    no.advance(DECK_CHECK_AFTER_MS);
    await no.store.actions.checkSentDecks();
    expect(no.store.getSnapshot().connector.decks).toEqual([]);
  });

  it("that doesn't open with this device's key is shown as such, and can be discarded", async () => {
    const { store, server } = await withDeck("deck-broken");
    expect(store.getSnapshot().connector.decks).toMatchObject([{ id: WEB_DECK_ID, opened: "broken" }]);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
    await store.actions.discardSentDeck(WEB_DECK_ID);
    expect(server.routes().at(-1)).toBe(`DELETE ${DECK_ROUTE}`);
    expect(store.getSnapshot().connector.decks).toEqual([]);
  });

  it("whose body the server sends but the app can't read is shown as one that didn't open, and isn't asked for again", async () => {
    const first = await atConsent(await linked("deck"), 3);
    await closeStore(first.store);
    // The deck's answer with a `sealed` that isn't base64, as an answer over the cap or a broken proxy reads.
    const http: AppHttp = async (request) => {
      const answer = await first.server.deps.http(request);
      if (!answer || request.method !== "GET" || !request.url.endsWith(DECK_ROUTE)) return answer;
      return { ...answer, body: JSON.stringify({ ...(JSON.parse(answer.body) as object), sealed: "not base64!" }) };
    };
    const clock: Clock = { now: () => NOON };
    const store = createAppStore({ ...first.env.deps(clock), connector: { ...first.server.deps, http } });
    await store.ready;
    await store.actions.checkSentDecks();
    expect(store.getSnapshot().connector.decks).toMatchObject([{ id: WEB_DECK_ID, opened: "broken" }]);
    await store.actions.checkSentDecks();
    expect(first.server.routes().filter((route) => route === `GET ${DECK_ROUTE}`)).toHaveLength(1);
    expect(await store.actions.takeSentDeck(WEB_DECK_ID, null)).toBeNull();
    await store.actions.discardSentDeck(WEB_DECK_ID);
    expect(store.getSnapshot().connector.decks).toEqual([]);
    await store.close();
  });
});

describe("the notice of what an assistant can send", () => {
  it("is due once for a link agreed to before the consent said it, and never for a new one", async () => {
    const { store, env, server } = await linked();
    expect(store.getSnapshot().connector.consentNotice).toBeNull();
    await closeStore(store);
    // As an app of the version before stored it: no decks, no consent version.
    const db = openNodeDb(env.dbPath);
    const [row] = await db.all<{ value: string }>("SELECT value FROM device_value WHERE key = 'connector'", []);
    const { decks: _decks, decksDone: _done, consentVersion: _version, ...older } = JSON.parse(row?.value ?? "{}") as Record<string, unknown>;
    await db.run("UPDATE device_value SET value = ? WHERE key = 'connector'", [JSON.stringify(older)]);
    const before = await open({ env, server });
    expect(before.store.getSnapshot().connector).toMatchObject({ linked: true, consentNotice: 1, decks: [] });
    await before.store.actions.consentNoticeSeen();
    expect(before.store.getSnapshot().connector.consentNotice).toBeNull();
    await closeStore(before.store);
    const later = await open({ env, server });
    expect(later.store.getSnapshot().connector.consentNotice).toBeNull();
  });

  it("decides when the app announces decks: a new link as it is made, an old one only once the notice was shown", async () => {
    const { store, env, server, advance } = await linked();
    const announcing = () => server.requests.map((request) => `${request.method} ${request.url.replace(/^https:\/\/[^/]+/, "")} ${request.headers[DECKS_HEADER] ?? "-"}`);
    expect(announcing()).toEqual(["POST /v1/link/challenge 1", "POST /v1/link 1", "PUT /v1/snapshot 1"]);
    await closeStore(store);
    const db = openNodeDb(env.dbPath);
    const [row] = await db.all<{ value: string }>("SELECT value FROM device_value WHERE key = 'connector'", []);
    const { consentVersion: _version, ...older } = JSON.parse(row?.value ?? "{}") as Record<string, unknown>;
    await db.run("UPDATE device_value SET value = ? WHERE key = 'connector'", [JSON.stringify(older)]);
    server.requests.length = 0;
    const before = await open({ env, server });
    advance(61 * MINUTE);
    await before.store.actions.refreshConnections();
    expect(announcing()).toEqual(["GET /v1/link -"]);
    await before.store.actions.consentNoticeSeen();
    expect(announcing()).toEqual(["GET /v1/link -", "GET /v1/link 1"]);
  });
});
