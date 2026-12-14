import { afterEach, describe, expect, it, vi } from "vitest";
import { openSnapshot } from "@studium-autopilot/connector";
import { fromBase64url, PLAN_HEADER } from "@studium-autopilot/connector/client";
import { WEB_DELETED_DECK } from "../native/webConnectorPlan";
import { assistantLine, deletedDecks } from "../screens/learning/assistantLine";
import { consentNotice } from "../screens/settings/consentText";
import { atConsent, closeStores, DEMO_REFRESH_TEST_MS, linked, platform } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

const deckIds = (store: Awaited<ReturnType<typeof linked>>["store"]) => store.getSnapshot().learning.decks.map((row) => row.deck.id);

describe("decks an assistant deletes", () => {
  it("uploads the decks' ids, deletes the named deck with its cards, shows it and brings it all back with Rückgängig", async () => {
    const { store, server, clock } = await linked("plan-decks");
    // A link made now announces that its plan changes may delete decks, and its snapshot names each deck's id.
    const upload = server.requests.find((request) => request.method === "PUT" && request.url.endsWith("/v1/snapshot"));
    expect(upload?.headers[PLAN_HEADER]).toBe("2");
    const link = JSON.parse(server.requests.find((request) => request.url.endsWith("/v1/link") && request.method === "POST")?.body as string) as { key: string };
    const stored = upload?.headers.authorization?.slice("Bearer ".length).split(".")[0] as string;
    const opened = await openSnapshot(platform, fromBase64url(link.key) as Uint8Array, stored, upload?.body as Uint8Array);
    expect(opened.kind === "ok" && opened.snapshot.cards?.decks.map((deck) => deck.id)).toContain(WEB_DELETED_DECK);

    // The upload's answer listed the change from claude.ai, confirmed: applied at once (and asking again finds nothing new).
    await store.actions.checkPlanChanges();
    expect(deckIds(store)).not.toContain(WEB_DELETED_DECK);
    expect(server.routes()).toContain("DELETE /v1/plan/planWeb000000000000000");
    const records = store.getSnapshot().assistantChanges;
    expect(assistantLine(records, clock.now())).toEqual({
      title: "Von deinem Assistenten (claude.ai)",
      meta: "Stapel „Mathematische Methoden – Grundlagen“ gelöscht",
      undoable: true,
    });
    expect(deletedDecks(records, clock.now())).toBe(true);

    expect(await store.actions.undoAssistantChanges()).toEqual({ undone: 1, kept: 0, shareKept: false });
    expect(deckIds(store)).toContain(WEB_DELETED_DECK);
    expect(store.getSnapshot().learning.notes(WEB_DELETED_DECK).length).toBeGreaterThan(0);
    expect(store.getSnapshot().learning.decks.find((row) => row.deck.id === WEB_DELETED_DECK)?.cardCount).toBeGreaterThan(0);
    expect(store.getSnapshot().assistantChanges).toEqual([]);
  });

  it("announces only plan changes for a link at consent 5, so no deletion is sent, until the notice is OK'd", async () => {
    const opened = await atConsent(await linked("connected"), 5);
    await opened.store.actions.refreshConnections();
    expect(opened.server.requests.at(-1)?.headers[PLAN_HEADER]).toBe("1");
    expect(consentNotice(5).title).toBe("Neu: Kartenstapel löschen");
    expect(consentNotice(5).message).toContain("Was dein Assistent löschen kann:");
  });
});
