import type { TodayPick } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { booksOf, cargoOf, deskView, type DeskInput } from "./deskModel";

const say = (more: Partial<DeskInput> & { open?: number[]; spent?: number }) =>
  deskView({
    cards: 0,
    unloaded: false,
    asks: false,
    cardsOnly: false,
    ...more,
    plan: { today: (more.open ?? []).map((minutes) => ({ minutes })), spent: more.spent ?? 0 },
  });
const words = (view: ReturnType<typeof deskView>) =>
  [view.title, view.line, view.cardsLine].map((text) => text?.replaceAll("\u00a0", " ") ?? null);

describe("the words", () => {
  it("say today's open time, with the cards due behind their mark", () => {
    const view = say({ open: [60, 95], cards: 13 });
    expect(words(view)).toEqual(["2 Std. 35 Min.", "heute lernen", "13 Karten"]);
    expect(view.label).toBe("Lernen · 2 Std. 35 Min. · heute lernen · 13 Karten");
    expect(words(say({ open: [50], spent: 60 }))).toEqual(["50 Min.", "heute noch", null]);
  });

  it("keep a number on one line with its unit", () => {
    expect(say({ open: [155] }).title).toBe("2\u00a0Std. 35\u00a0Min.");
  });

  it("never call the day done while cards are due", () => {
    expect(say({ cards: 3, spent: 60 })).toMatchObject({ line: "heute noch" });
    expect(words(say({ cards: 1 }))).toEqual(["1 Karte", "heute lernen", null]);
  });

  it("say that the day is done, or that nothing is planned", () => {
    expect(say({ spent: 155 })).toMatchObject({ title: "geschafft", inWords: true });
    expect(say({})).toMatchObject({ title: "nichts eingeplant", inWords: true });
  });

  it("don't claim an empty plan that was never loaded, but keep what the student has", () => {
    expect(say({ unloaded: true })).toMatchObject({ title: "Noch nicht geladen", line: null });
    expect(words(say({ unloaded: true, cards: 13 }))[0]).toBe("13 Karten");
  });

  it("ask where the student stands while the Lernplan knows nothing of them, but not over what is there", () => {
    expect(words(say({ asks: true }))).toEqual(["Wo stehst du?", "Lernplan einrichten", null]);
    expect(say({ asks: true, cards: 13 }).line).toBe("heute lernen");
    expect(say({ asks: true, unloaded: true }).title).toBe("Noch nicht geladen");
  });

  it("count the cards alone for a programme without a Lernplan", () => {
    expect(say({ cardsOnly: true, open: [60], cards: 4 }).label).toBe("Karteikarten · 4 Karten · heute lernen");
    expect(words(say({ cardsOnly: true }))).toEqual(["keine Karten", "heute fällig", null]);
  });
});

describe("the books", () => {
  const pick = (id: string, moduleCode: string | null) => ({ id, moduleCode, minutes: 30 }) as unknown as TodayPick;

  it("are today's rows in their modules' colours, the open ones first", () => {
    const plan = { today: [pick("a", "S100"), pick("b", null)], done: [pick("c", "B180")] };
    const books = booksOf(plan, (code) => code ?? "grey");
    expect(books.map(({ colour, done }) => [colour, done])).toEqual([
      ["S100", false],
      ["grey", false],
      ["B180", true],
    ]);
  });
});

describe("the boat", () => {
  const book = (key: string, done: boolean, colour = key) => ({ key, colour, done });

  it("carries the books while one of them is open, cards due or not", () => {
    const books = [book("a", false), book("b", true)];
    expect(cargoOf(books, true)).toEqual({ kind: "books", books });
  });

  it("carries the cards when they are all that is left", () => {
    expect(cargoOf([book("a", true)], true)).toEqual({ kind: "cards" });
    expect(cargoOf([], true)).toEqual({ kind: "cards" });
  });

  it("flies pennants in the books' colours once all is done, and is just a boat where nothing was planned", () => {
    const done = [book("a", true, "green"), book("b", true, "blue"), book("c", true, "green")];
    expect(cargoOf(done, false)).toEqual({ kind: "pennants", colours: ["green", "blue"] });
    expect(cargoOf([], false)).toEqual({ kind: "nothing" });
  });
});
