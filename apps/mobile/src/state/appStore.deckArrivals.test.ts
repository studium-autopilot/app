/** Decks an assistant sent that came in on their own, many of them: their records in the database, and Rückgängig. */
import type { AppHttp } from "@studium-autopilot/connector/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import type { ArrivalsQuestion, ArrivalsUndo, DeckArrival } from "./deckArrivals";
import { closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, NOON, open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const HOUR = 3_600_000;
type Store = Awaited<ReturnType<typeof open>>["store"];
/** The records the screens show, as the line hands them on. */
const shownIds = (store: Store) => store.getSnapshot().deckArrivals.map((one) => one.id);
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
  // While `release` waits, the server's answer to the deck's DELETE does: the deck is stored and in memory, not on the screen yet.
  const deleting: { asked: boolean; release: Promise<void> | null } = { asked: false, release: null };
  const http: AppHttp = async (request) => {
    if (request.method === "DELETE" && request.url.includes("/v1/deck/")) {
      deleting.asked = true;
      await deleting.release;
    }
    return opened.server.deps.http(request);
  };
  const connector = { ...opened.server.deps, http };
  const again = await open({ env: opened.env, server: opened.server, deps: { random, connector } });
  /** "Ja" to chatgpt.com, whose deck waited for it: it comes in on its own. */
  const oneMore = async () => {
    await again.store.actions.connector.confirmConnection("grant-chatgpt.com");
    await again.store.actions.connector.refreshConnections();
    await vi.waitFor(() => expect(again.server.routes()).toContain("DELETE /v1/deck/deckWeb000000000000000"));
  };
  return { ...again, own, records, oneMore, inArrival, deleting };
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
    expect(await store.actions.connector.undoDeckArrivals(shownIds(store))).toEqual({ kind: "done", removed: 31 });
    expect(deckIds(store)).toEqual(own);
    expect(store.getSnapshot().deckArrivals).toEqual([]);
  });

  it("takes only the decks shown at the tap: one arriving then stays, with its own Rückgängig", async () => {
    const { store, own, records, oneMore, inArrival } = await withArrived(30);
    const undone: Promise<ArrivalsUndo>[] = [];
    inArrival.run = () => void undone.push(store.actions.connector.undoDeckArrivals(shownIds(store)));
    await oneMore();
    expect(await Promise.all(undone)).toEqual([{ kind: "done", removed: records.length }]);
    const left = store.getSnapshot().deckArrivals;
    expect(left.map((one) => one.id)).toEqual(["deckWeb000000000000000"]);
    expect(deckIds(store)).toEqual([...own, left[0]?.deckId]);
  });

  for (const button of ["Rückgängig", "OK"] as const)
    it(`leaves a deck the line doesn't show yet its line when the student taps ${button}`, async () => {
      const { store, own, records, oneMore, deleting } = await withArrived(1);
      let release = () => {};
      deleting.release = new Promise((resolve) => (release = resolve));
      const arriving = oneMore();
      await vi.waitFor(() => expect(deleting.asked).toBe(true));
      expect(shownIds(store)).toEqual(records.map((one) => one.id));
      const tapped =
        button === "OK"
          ? await store.actions.connector.dismissDeckArrivals(shownIds(store))
          : await store.actions.connector.undoDeckArrivals(shownIds(store));
      expect(tapped).toEqual(button === "OK" ? undefined : { kind: "done", removed: 1 });
      release();
      await arriving;
      expect(shownIds(store)).toEqual(["deckWeb000000000000000"]);
      const kept = button === "OK" ? records.map((one) => one.deckId) : [];
      expect(deckIds(store)).toEqual([...own, ...kept, store.getSnapshot().deckArrivals[0]?.deckId]);
    });

  it("keeps the line for a deck that arrives while the student taps OK", async () => {
    const { store, own, records, oneMore, inArrival } = await withArrived(2);
    const done: Promise<void>[] = [];
    inArrival.run = () => void done.push(store.actions.connector.dismissDeckArrivals(shownIds(store)));
    await oneMore();
    await Promise.all(done);
    expect([done.length, store.getSnapshot().deckArrivals.map((one) => one.id)]).toEqual([
      1,
      ["deckWeb000000000000000"],
    ]);
    expect(deckIds(store)).toHaveLength(own.length + records.length + 1);
  });
});

/** What the student does with the deck that came: `learnt` or `changed` says how the question names it. */
const USES: readonly [
  name: string,
  kind: "learnt" | "changed",
  use: (store: Store, deckId: string) => Promise<unknown>,
][] = [
  [
    "rated a card of",
    "learnt",
    async (store, deckId) => (await store.actions.learning.startLearning({ deckId })).answer(3, 1_000),
  ],
  ["renamed", "changed", (store, deckId) => store.actions.learning.updateDeck(deckId, { title: "Klausur" })],
  [
    "edited a card of",
    "changed",
    (store, deckId) =>
      store.actions.learning.updateNote(firstNote(store, deckId), { kind: "basic", front: "Neu", back: "Anders" }),
  ],
  [
    "added a card to",
    "changed",
    (store, deckId) => store.actions.learning.addNote(deckId, { kind: "basic", front: "Eigene", back: "Karte" }),
  ],
  ["deleted a card of", "changed", (store, deckId) => store.actions.learning.deleteNote(firstNote(store, deckId))],
  [
    "suspended a card of",
    "changed",
    (store, deckId) => store.actions.learning.setCard(firstNote(store, deckId), "suspend"),
  ],
];
const firstNote = (store: Store, deckId: string) => store.getSnapshot().learning.notes(deckId)[0]?.id as string;

/** The stand-in's deck, come in on its own; `old`: its record as versions before the stamp was kept wrote it. */
async function arrivedDeck(old = false) {
  const opened = await linked("deck");
  await opened.store.actions.connector.refreshConnections();
  expect(opened.store.getSnapshot().deckArrivals).toHaveLength(1);
  const [record] = opened.store.getSnapshot().deckArrivals;
  opened.advance(HOUR);
  if (!old) return { ...opened, deckId: record?.deckId as string };
  await closeStore(opened.store);
  const db = openNodeDb(opened.env.dbPath);
  await db.run("UPDATE device_value SET value = json_remove(value, '$[0].at') WHERE key = 'deckArrivals'");
  await db.close();
  const again = await open({ env: opened.env, server: opened.server });
  expect(again.store.getSnapshot().deckArrivals[0]).not.toHaveProperty("at");
  return { ...again, deckId: record?.deckId as string };
}

describe("Rückgängig for a deck the student has worked with", () => {
  for (const old of [false, true]) {
    const which = old ? "stored by an earlier version" : "come in now";
    it(`takes an untouched deck ${which} without a question`, async () => {
      const { store, deckId } = await arrivedDeck(old);
      expect(await store.actions.connector.undoDeckArrivals(shownIds(store))).toEqual({ kind: "done", removed: 1 });
      expect(deckIds(store)).not.toContain(deckId);
    });

    for (const [name, kind, use] of USES)
      it(`asks first when the student ${name} a deck ${which}`, async () => {
        const { store, deckId } = await arrivedDeck(old);
        await use(store, deckId);
        const before = store.getSnapshot();
        const outcome = await store.actions.connector.undoDeckArrivals(shownIds(store));
        expect(outcome).toMatchObject({
          kind: "ask",
          question: { decks: 1, learnt: kind === "learnt" ? 1 : 0, changed: kind === "changed" ? 1 : 0 },
        });
        // Abbrechen: nothing went, and the line still offers it.
        expect(deckIds(store)).toContain(deckId);
        expect(store.getSnapshot().deckArrivals).toEqual(before.deckArrivals);
        const { question } = outcome as { question: ArrivalsQuestion };
        expect(await store.actions.connector.undoDeckArrivals(question.ids, true)).toEqual({
          kind: "done",
          removed: 1,
        });
        expect(deckIds(store)).not.toContain(deckId);
        expect(store.getSnapshot().deckArrivals).toEqual([]);
      });
  }

  it("takes back only the decks it asked about, not one that came while the question was open", async () => {
    const { store, own, records, oneMore } = await withArrived(3);
    await store.actions.learning.addNote(records[0]?.deckId as string, {
      kind: "basic",
      front: "Eigene",
      back: "Karte",
    });
    const outcome = await store.actions.connector.undoDeckArrivals(shownIds(store));
    expect(outcome).toEqual({
      kind: "ask",
      question: { ids: records.map((one) => one.id), decks: 3, title: null, learnt: 0, changed: 1 },
    });
    await oneMore();
    const { question } = outcome as { question: ArrivalsQuestion };
    expect(await store.actions.connector.undoDeckArrivals(question.ids, true)).toEqual({ kind: "done", removed: 3 });
    const left = store.getSnapshot().deckArrivals;
    expect(left.map((one) => one.id)).toEqual(["deckWeb000000000000000"]);
    expect(deckIds(store)).toEqual([...own, left[0]?.deckId]);
  });
});
