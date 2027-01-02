/** Card changes and new decks an assistant sent, from the server's listing to the line with Rückgängig (consent 8). */
import { CARDS_HEADER, DECK_DELETES_HEADER } from "@studium-autopilot/connector/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WEB_DECK } from "../native/webConnectorDeck";
import { WEB_DELETED_DECK } from "../native/webConnectorPlan";
import { assistantLine, touchedCards, undoToast } from "../screens/learning/assistantLine";
import { joinParts } from "../ui/text";
import { atConsent, closeStores, DEMO_REFRESH_TEST_MS, linked, type open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

type Store = Awaited<ReturnType<typeof open>>["store"];
const notes = (store: Store) => store.getSnapshot().learning.notes(WEB_DELETED_DECK);
const title = (store: Store) =>
  store.getSnapshot().learning.decks.find((row) => row.deck.id === WEB_DELETED_DECK)?.deck.title;

describe("cards an assistant changes", () => {
  it("applies the change once, shows it on Heute and under Karteikarten, and takes it back", async () => {
    const { store, server, clock } = await linked("plan-cards");
    const upload = server.requests.find((request) => request.method === "PUT" && request.url.endsWith("/v1/snapshot"));
    expect([upload?.headers[DECK_DELETES_HEADER], upload?.headers[CARDS_HEADER]]).toEqual(["1", "1"]);
    await store.actions.connector.checkPlanChanges();
    expect(title(store)).toBe("Mathe für die Klausur");
    expect(notes(store)).toHaveLength(12);
    expect(notes(store).at(-1)).toMatchObject({ chapter: "Optimierung", kind: "basic" });
    expect(notes(store).find((note) => note.id === "kds1006")).toMatchObject({
      front: "Ableitung von ln(x) für x > 0",
      chapter: "Univariate Funktionen",
    });
    expect(notes(store).some((note) => note.id === "kds1003")).toBe(false);
    expect(server.routes()).toContain("DELETE /v1/plan/planWeb000000000000000");
    const records = store.getSnapshot().assistantChanges;
    expect(records).toHaveLength(1);
    expect(assistantLine(records, clock.now())).toEqual({
      title: "Von deinem Assistenten (claude.ai)",
      meta: joinParts(
        "1 Karte neu, 1 geändert, 1 gelöscht in „Mathe für die Klausur“",
        "„Mathematische Methoden – Grundlagen“ heißt jetzt „Mathe für die Klausur“",
      ),
      undoable: true,
    });
    expect(touchedCards(records, clock.now())).toBe(true);
    const outcome = await store.actions.connector.undoAssistantChanges();
    expect([outcome, undoToast(outcome)]).toEqual([{ undone: 4, kept: 0, shareKept: false }, "Rückgängig gemacht."]);
    expect(title(store)).toBe("Mathematische Methoden – Grundlagen");
    expect(notes(store)).toHaveLength(12);
    expect(notes(store).find((note) => note.id === "kds1006")?.front).toBe("Ableitung von $\\ln(x)$");
    expect(store.getSnapshot().assistantChanges).toEqual([]);
  });

  it("adds a new deck sent the same way, on the line of new decks", async () => {
    const { store } = await linked("plan-new-deck");
    await store.actions.connector.checkPlanChanges();
    const added = store.getSnapshot().learning.decks.find((row) => row.deck.title === WEB_DECK.title);
    expect(added?.deck.moduleCode).toBe("S100");
    expect(store.getSnapshot().learning.notes(added?.deck.id ?? "")).toHaveLength(WEB_DECK.notes.length);
    expect(store.getSnapshot()).toMatchObject({
      assistantChanges: [],
      deckArrivals: [{ title: WEB_DECK.title, deckId: added?.deck.id }],
    });
  });

  it("are not announced on a device below consent 8, so the server sends it none", async () => {
    const opened = await atConsent(await linked("connected"), 7);
    await opened.store.actions.connector.refreshConnections();
    const last = opened.server.requests.at(-1)?.headers ?? {};
    expect([last[DECK_DELETES_HEADER], last[CARDS_HEADER]]).toEqual(["1", undefined]);
    expect(opened.store.getSnapshot().connector).toMatchObject({ consentNotice: 7, cards: null });
  });
});
