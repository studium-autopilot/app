import { afterEach, describe, expect, it, vi } from "vitest";
import { openSnapshot } from "@studium-autopilot/connector";
import { DECK_DELETES_HEADER, fromBase64url, PLAN_HEADER } from "@studium-autopilot/connector/client";
import { WEB_DELETED_DECK } from "../native/webConnectorPlan";
import { assistantLine, touchedCards } from "../screens/learning/assistantLine";
import { consentNotice } from "../screens/settings/consentNotice";
import type { AssistantChange } from "./assistantChanges";
import { shownChanges } from "./assistantChanges";
import { openNodeDb } from "../data/testing/nodeDb";
import {
  atConsent,
  closeStore,
  closeStores,
  DEMO_REFRESH_TEST_MS,
  FIRST_REFRESH_MS,
  linked,
  NOON,
  open,
  platform,
} from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

const HOUR = 3_600_000;
type Store = Awaited<ReturnType<typeof open>>["store"];
const deckIds = (store: Store) => store.getSnapshot().learning.decks.map((row) => row.deck.id);

/**
 * As `linked("plan-decks")`, but the student renames the deck after the deletion was sent and before the app applies it: the
 * device's clock runs an hour ahead of the server's, so the link, made an hour (device time) after the rename, carries a deletion
 * the server sent before it.
 */
async function renamedFirst() {
  const opened = await open({ start: "plan-decks" });
  await opened.store.actions.account.saveUniLogin("demo", "x");
  await vi.waitFor(
    () => expect(opened.store.getSnapshot().connections.refresh).toMatchObject({ running: false, lastSuccessAt: NOON }),
    { timeout: FIRST_REFRESH_MS },
  );
  opened.advance(2 * HOUR);
  await opened.store.actions.learning.updateDeck(WEB_DELETED_DECK, { title: "Mathe" });
  opened.advance(-HOUR);
  const outcome = await opened.store.actions.connector.connectAssistant();
  if (outcome.kind !== "code") throw new Error(`no code: ${JSON.stringify(outcome)}`);
  return opened;
}

describe("decks an assistant deletes", () => {
  it("uploads the decks' ids, deletes the named deck with its cards, shows it and brings it all back with Rückgängig", async () => {
    const { store, server, clock } = await linked("plan-decks");
    // A link made now announces that its plan changes may delete decks, and its snapshot names each deck's id.
    const upload = server.requests.find((request) => request.method === "PUT" && request.url.endsWith("/v1/snapshot"));
    expect([upload?.headers[PLAN_HEADER], upload?.headers[DECK_DELETES_HEADER]]).toEqual(["1", "1"]);
    const link = JSON.parse(
      server.requests.find((request) => request.url.endsWith("/v1/link") && request.method === "POST")?.body as string,
    ) as { key: string };
    const stored = upload?.headers.authorization?.slice("Bearer ".length).split(".")[0] as string;
    const opened = await openSnapshot(
      platform,
      fromBase64url(link.key) as Uint8Array,
      stored,
      upload?.body as Uint8Array,
    );
    expect(opened.kind === "ok" && opened.snapshot.cards?.decks.map((deck) => deck.id)).toContain(WEB_DELETED_DECK);

    // The upload's answer listed the change from claude.ai, confirmed: applied at once (and asking again finds nothing new).
    await store.actions.connector.checkPlanChanges();
    expect(deckIds(store)).not.toContain(WEB_DELETED_DECK);
    expect(server.routes()).toContain("DELETE /v1/plan/planWeb000000000000000");
    const records = store.getSnapshot().assistantChanges;
    expect(assistantLine(records, clock.now())).toEqual({
      title: "Von deinem Assistenten (claude.ai)",
      meta: "Stapel „Mathematische Methoden – Grundlagen“ gelöscht",
      undoable: true,
    });
    expect(touchedCards(records, clock.now())).toBe(true);

    expect(await store.actions.connector.undoAssistantChanges()).toEqual({ undone: 1, kept: 0, shareKept: false });
    expect(deckIds(store)).toContain(WEB_DELETED_DECK);
    expect(store.getSnapshot().learning.notes(WEB_DELETED_DECK).length).toBeGreaterThan(0);
    expect(
      store.getSnapshot().learning.decks.find((row) => row.deck.id === WEB_DELETED_DECK)?.cardCount,
    ).toBeGreaterThan(0);
    expect(store.getSnapshot().assistantChanges).toEqual([]);
  });

  it("takes the deleted cards out of an open session and puts them back with Rückgängig", async () => {
    // chatgpt.com, new, sent the deletion: it waits until "Ja", so the session opens on every deck first.
    const { store } = await linked("plan-decks-new");
    const session = await store.actions.learning.startLearning({});
    const total = () => session.getSnapshot().done + session.getSnapshot().remaining;
    const before = total();
    await store.actions.connector.confirmConnection("grant-chatgpt.com");
    await store.actions.connector.checkPlanChanges();
    expect(deckIds(store)).not.toContain(WEB_DELETED_DECK);
    await vi.waitFor(() => expect(total()).toBeLessThan(before));
    expect(session.getSnapshot().card?.deckId).not.toBe(WEB_DELETED_DECK);
    await store.actions.connector.undoAssistantChanges();
    await vi.waitFor(() => expect(total()).toBe(before));
  });

  // Another tombstone of the same deck, as the student's own Löschen synced from another device writes it: later, or in the same
  // millisecond from another device (which sync orders after this one's).
  for (const [other, change] of [
    ["a later one", "updated_at = updated_at + 60000"],
    ["another device's of the same millisecond", "updated_by = 'zz-other-device'"],
  ] as const) {
    it(`brings a deck back only from its own deletion, never from ${other}`, async () => {
      const opened = await linked("plan-decks");
      await opened.store.actions.connector.checkPlanChanges();
      expect(deckIds(opened.store)).not.toContain(WEB_DELETED_DECK);
      await closeStore(opened.store);
      const db = openNodeDb(opened.env.dbPath);
      await db.run(`UPDATE user_row SET ${change} WHERE kind = 'deck' AND key = ?`, [WEB_DELETED_DECK]);
      await db.close();
      const again = await open({ env: opened.env, server: opened.server });
      expect(deckIds(again.store)).not.toContain(WEB_DELETED_DECK);
      expect(await again.store.actions.connector.undoAssistantChanges()).toMatchObject({ undone: 0 });
      expect(deckIds(again.store)).not.toContain(WEB_DELETED_DECK);
    });
  }

  it("brings back the deck but not a card the student deleted later on its own", async () => {
    const opened = await linked("plan-decks");
    await opened.store.actions.connector.checkPlanChanges();
    await closeStore(opened.store);
    const db = openNodeDb(opened.env.dbPath);
    const notes = await db.all<{ key: string }>(
      "SELECT key FROM user_row WHERE kind = 'note' AND deleted = 1 AND json_extract(value, '$.deckId') = ? ORDER BY key",
      [WEB_DELETED_DECK],
    );
    const later = notes[0]?.key as string;
    // A later tombstone of one card: the student's Löschen of that card on another device, synced in.
    await db.run(
      "UPDATE user_row SET updated_at = updated_at + 60000, updated_by = 'other-device' WHERE kind = 'note' AND key = ?",
      [later],
    );
    await db.close();
    const again = await open({ env: opened.env, server: opened.server });
    await again.store.actions.connector.undoAssistantChanges();
    expect(deckIds(again.store)).toContain(WEB_DELETED_DECK);
    const back = again.store
      .getSnapshot()
      .learning.notes(WEB_DELETED_DECK)
      .map((note) => note.id);
    expect([back.length, back.includes(later)]).toEqual([notes.length - 1, false]);
  });

  it("keeps a deck the student renamed after the deletion was sent, and says so", async () => {
    // Renamed at 14:00, the deletion sent at 13:00: the student's later edit wins, as over an assistant's tick.
    const { store, clock } = await renamedFirst();
    await store.actions.connector.checkPlanChanges();
    expect(deckIds(store)).toContain(WEB_DELETED_DECK);
    expect(assistantLine(store.getSnapshot().assistantChanges, clock.now())?.meta).toBe(
      "1 Stapel hattest du seitdem selbst geändert, er bleibt",
    );
  });

  it("announces only plan changes for a link at consent 5, so no deletion is sent, until the notice is OK'd", async () => {
    const opened = await atConsent(await linked("connected"), 5);
    await opened.store.actions.connector.refreshConnections();
    const last = opened.server.requests.at(-1)?.headers ?? {};
    expect([last[PLAN_HEADER], last[DECK_DELETES_HEADER]]).toEqual(["1", undefined]);
  });

  it("deletes nothing on a device below consent 6, even when a deletion reaches it, and says it didn't open", async () => {
    // chatgpt.com, new, sent the deletion: it waits until "Ja", by when the device reads as consent 5 (an older build over it).
    const opened = await atConsent(await linked("plan-decks-new"), 5);
    await opened.store.actions.connector.confirmConnection("grant-chatgpt.com");
    await opened.store.actions.connector.checkPlanChanges();
    expect(opened.server.routes()).toContain("GET /v1/plan/planWeb000000000000000");
    expect(deckIds(opened.store)).toContain(WEB_DELETED_DECK);
    expect(assistantLine(opened.store.getSnapshot().assistantChanges, opened.clock.now())?.title).toBe(
      "Eine Änderung deines Assistenten ließ sich nicht öffnen.",
    );
  });

  it("names deck deletion in the consent 5 notice", () => {
    expect(consentNotice(5).title).toBe("Neu: Karten und Kartenstapel");
    expect(consentNotice(5).message).toContain("Was dein Assistent löschen kann:");
  });

  it("keeps a record that deleted decks for its 7 days, beyond the 10 the line keeps", () => {
    const record = (i: number, decks: boolean): AssistantChange => ({
      id: `c${i}`,
      from: null,
      sent: i,
      appliedAt: NOON + i * HOUR,
      module: decks ? null : "S100",
      rows: decks ? [] : [[`S100#${i}`, 0, 1]],
      missing: 0,
      kept: 0,
      shareKept: false,
      broken: false,
      ...(decks ? { decks: [{ id: "deck-a1", title: "Mathe", notes: [] }] } : {}),
    });
    const records = [record(0, true), ...Array.from({ length: 12 }, (_, i) => record(i + 1, false))];
    expect(shownChanges(records, NOON + 20 * HOUR).map((one) => one.id)).toEqual([
      ...Array.from({ length: 10 }, (_, i) => `c${12 - i}`),
      "c0",
    ]);
    expect(shownChanges(records, NOON + 8 * 24 * HOUR)).toEqual([]);
  });
});
