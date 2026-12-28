/** What the consent promises of Rückgängig: a new deck for 7 days however many come, and the 10 newest Lernplan changes. */
import { describe, expect, it } from "vitest";
import { arrivalUndoQuestion, arrivalUndoToast, deckArrivalLine } from "../screens/learning/deckArrivalLine";
import { shownChanges, type AssistantChange } from "./assistantChanges";
import { DECK_ARRIVAL_DAYS, shownArrivals, type DeckArrival } from "./deckArrivals";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 10, 11, 11, 0);
const WEEK = DECK_ARRIVAL_DAYS * 24 * HOUR;

const arrival = (i: number, arrivedAt: number): DeckArrival => ({
  id: `sent${i}`,
  from: { client: "claude.ai", kind: "web" },
  sent: arrivedAt,
  arrivedAt,
  deckId: `deck-${i}`,
  title: `Stapel ${i}`,
  cards: 12,
});

/** A change `hours` ago; `ticks` moved chapters, `decks` deleted ones. */
const change = (hours: number, ticks: number, decks = 0, more: Partial<AssistantChange> = {}): AssistantChange => ({
  id: `c${hours}`,
  from: { client: "claude.ai", kind: "web" },
  sent: NOW - hours * HOUR,
  appliedAt: NOW - hours * HOUR,
  module: ticks ? "S100" : null,
  rows: Array.from({ length: ticks }, (_, i) => [`S100#${hours}-${i}`, 0, 1] as const),
  missing: 0,
  kept: 0,
  shareKept: false,
  broken: false,
  ...(decks
    ? { decks: Array.from({ length: decks }, (_, i) => ({ id: `d${hours}-${i}`, title: "Mathe", notes: ["n"] })) }
    : {}),
  ...more,
});
const ids = (records: readonly { id: string }[]) => records.map((record) => record.id);

describe("decks that came in on their own", () => {
  it("can each be undone for 7 days, also the oldest of 30", () => {
    const records = Array.from({ length: 30 }, (_, i) => arrival(i, NOW - i * HOUR));
    expect(ids(shownArrivals(records, NOW))).toEqual(ids(records));
    // The oldest came 29 hours before the newest: it goes 7 days after it came, the others stay.
    expect(shownArrivals(records, NOW - 29 * HOUR + WEEK - 1)).toHaveLength(30);
    expect(ids(shownArrivals(records, NOW - 29 * HOUR + WEEK))).toEqual(ids(records.slice(0, 29)));
  });

  it("stand in one line that counts them, with one that didn't open", () => {
    const records = Array.from({ length: 30 }, (_, i) => arrival(i, NOW - i * HOUR));
    const broken = { ...arrival(30, NOW), deckId: null, title: null, cards: 0 };
    const line = deckArrivalLine([broken, ...records], NOW, new Set(["deck-29"]));
    expect(line).toEqual({
      title: "Von deinem Assistenten (claude.ai)",
      meta: "30 neue Stapel · 360 Karten · 1 Stapel ließ sich nicht öffnen",
      undoable: true,
    });
    expect(arrivalUndoToast(30)).toBe("30 Stapel entfernt.");
  });

  it("are asked about by how many go and what the student put into them", () => {
    const asked = (decks: number, learnt: number, changed: number) => {
      const title = decks === 1 ? "Vokabeln" : null;
      const question = arrivalUndoQuestion({ ids: [], decks, title, learnt, changed });
      return [question.title, question.message];
    };
    const end = " Das Löschen lässt sich nicht rückgängig machen.";
    expect(asked(30, 3, 0)).toEqual(["30 Stapel löschen?", `Mit 3 davon hast du schon gelernt.${end}`]);
    expect(asked(30, 3, 2)[1]).toBe(`Mit 3 davon hast du schon gelernt, 2 hast du geändert.${end}`);
    expect(asked(30, 0, 1)[1]).toBe(`1 davon hast du geändert.${end}`);
    expect(asked(1, 1, 0)).toEqual(["„Vokabeln“ löschen?", `Du hast schon damit gelernt.${end}`]);
    expect(asked(1, 0, 1)[1]).toBe(`Du hast ihn geändert.${end}`);
    expect(asked(1, 1, 1)[1]).toBe(`Du hast schon damit gelernt und ihn geändert.${end}`);
  });
});

describe("the 10 newest Lernplan changes", () => {
  it("are 10 Lernplan changes, whatever else the assistant sent since", () => {
    const deletions = Array.from({ length: 8 }, (_, i) => change(i, 0, 1));
    const nothing = [change(8, 0, 0, { broken: true }), change(9, 0, 0, { module: "S100", missing: 2 })];
    const plan = Array.from({ length: 12 }, (_, i) => change(10 + i, 1));
    const shown = shownChanges([...plan, ...nothing, ...deletions], NOW);
    expect(ids(shown)).toEqual(ids([...deletions, ...nothing, ...plan.slice(0, 10)]));
  });

  it("count one that moved only the share, and none that left everything as it was", () => {
    const share = Array.from({ length: 11 }, (_, i) => change(i + 1, 0, 0, { share: [60, 70] }));
    const same = change(0, 0, 0, { share: [60, 60], rows: [["S100#1", 1, 1]], module: "S100", kept: 1 });
    expect(ids(shownChanges([same, ...share], NOW))).toEqual(ids([same, ...share.slice(0, 10)]));
  });

  it("leave a change that did both only its deleted decks once 10 newer ones came", () => {
    const both = change(20, 2, 1, { share: [60, 80], missing: 1, kept: 1, shareKept: true });
    const newer = (n: number) => Array.from({ length: n }, (_, i) => change(i, 1));
    expect(shownChanges([both, ...newer(9)], NOW).at(-1)).toEqual(both);
    // Its decks come back for 7 days, as the consent says of decks; its ticks are the 11th Lernplan change.
    expect(shownChanges([both, ...newer(10)], NOW).at(-1)).toEqual({ ...change(20, 0, 1), decks: both.decks });
    expect(shownChanges(shownChanges([both, ...newer(10)], NOW), NOW)).toHaveLength(11);
  });
});

describe("the 20 newest changes of cards", () => {
  const cards = {
    deckId: "d",
    title: "Mathe",
    moduleCode: null,
    added: ["k"],
    rewritten: [],
    removed: [],
    at: 1,
    by: "x",
  };
  it("count apart from the Lernplan's 10", () => {
    const changed = Array.from({ length: 22 }, (_, i) => change(i, 0, 0, { cards }));
    const plan = Array.from({ length: 11 }, (_, i) => change(30 + i, 1));
    expect(ids(shownChanges([...changed, ...plan], NOW))).toEqual(ids([...changed.slice(0, 20), ...plan.slice(0, 10)]));
  });
});
