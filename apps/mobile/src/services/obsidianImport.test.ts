import { afterEach, describe, expect, it } from "vitest";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { createTestEnvironment } from "./testing/nodeDeps";

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

const T = Date.UTC(2026, 9, 20, 8, 0);
const DAY = 86_400_000;
const line = (value: object) => JSON.stringify(value);

/** An invented vault: two deck notes and the log of one device. */
const vault = [
  {
    name: "E101 Karteikarten.md",
    text: ["---", 'code: "E101"', "---", "# Grundbegriffe", "", "Opportunitätskosten ::: entgangener Nutzen der besten Alternative ^k0e1001", "", "Grenznutzen :: Nutzen der letzten Einheit ^k0e1002"].join("\n"),
  },
  { name: "S100 Lineare Algebra.md", text: "Rang einer Matrix :: Zahl linear unabhängiger Zeilen ^k0s1001" },
  {
    name: "g-1a2b3c.jsonl",
    text: [
      line({ v: 1, geraet: "g-1a2b3c", inhalt: "Lernstand der Karteikarten (Studium Autopilot)" }),
      line({ k: "k0e1001", t: T, b: 3, d: 4000 }),
      line({ k: "k0e1001", t: T + 10 * 60_000, b: 3, d: 3000 }),
      line({ k: "k0e1001-r", t: T + DAY, b: 1, d: 8000 }),
      line({ k: "k0s1001", t: T + DAY, a: "aus" }),
      line({ k: "?9f8e", t: T + 2 * DAY, b: 3 }),
    ].join("\n"),
  },
];

describe("moving over from Obsidian", () => {
  it("brings the decks, cards and their history over, and a second run changes nothing", async () => {
    const env = createTestEnvironment();
    const store = createAppStore({ ...env.deps({ now: () => T + 20 * DAY }), autoRefresh: false });
    stores.push(store);
    await store.ready;

    const preview = await store.actions.previewObsidianImport(vault);
    expect(preview).toMatchObject({ decks: 2, newDecks: 2, added: 3, updated: 0, ratings: 3, skipped: { withoutId: 1, unreadable: 0, textWarnings: 0 } });
    await preview.apply();
    const learning = store.getSnapshot().learning;
    expect(learning.decks.map((d) => [d.deck.title, d.deck.moduleCode, d.cardCount])).toEqual([
      ["E101 Karteikarten", "E101", 3],
      ["S100 Lineare Algebra", "S100", 1],
    ]);
    const [forward, reverse] = learning.noteCards("k0e1001");
    expect(forward).toMatchObject({ status: "due", reviews: [{ rating: 3 }, { rating: 3 }] });
    expect(reverse).toMatchObject({ reviews: [{ rating: 1, phaseBefore: "new" }] });
    expect(learning.noteCards("k0s1001")[0]?.status).toBe("suspended");

    const again = await store.actions.previewObsidianImport(vault);
    expect(again).toMatchObject({ decks: 2, newDecks: 0, added: 0, updated: 0, ratings: 0 });

    // Learning goes on in the app on top of the imported history.
    await (await store.actions.startLearning({})).answer(3, 2000);
    expect(store.getSnapshot().learning.stats(null).today.reviews).toBe(1);
  });

  it("makes one deck of two deck notes with the same title and module", async () => {
    const env = createTestEnvironment();
    const store = createAppStore({ ...env.deps({ now: () => T }), autoRefresh: false });
    stores.push(store);
    const copy = { name: "S100 Lineare Algebra.md", text: "Determinante :: Volumenfaktor der Abbildung ^k0s1002" };
    const preview = await store.actions.previewObsidianImport([...vault.slice(1, 2), copy]);
    expect(preview).toMatchObject({ newDecks: 1, added: 2 });
    await preview.apply();
    expect(store.getSnapshot().learning.decks.map((d) => [d.deck.title, d.cardCount])).toEqual([["S100 Lineare Algebra", 2]]);
  });
});
