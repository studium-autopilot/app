import type { TodayPick } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { layersOf, type SceneFrame } from "../scene/drawing";
import { lightAt } from "../scene/light";
import { booksOf, deskView, type DeskInput } from "./deskModel";
import { deskShapes, type DeskFacts } from "./deskShapes";
import type { Book } from "./pileShapes";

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
    expect(say({ cards: 3, spent: 60 })).toMatchObject({ line: "heute noch", working: true, idle: false });
    expect(words(say({ cards: 1 }))).toEqual(["1 Karte", "heute lernen", null]);
  });

  it("say that the day is done, or that nothing is planned", () => {
    expect(say({ spent: 155 })).toMatchObject({ title: "geschafft", inWords: true, working: false, idle: false });
    expect(say({})).toMatchObject({ title: "nichts eingeplant", inWords: true, working: false, idle: true });
  });

  it("don't claim an empty plan that was never loaded, but keep what the student has", () => {
    expect(say({ unloaded: true })).toMatchObject({ title: "Noch nicht geladen", line: null, idle: false });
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

describe("the picture", () => {
  const book = (i: number, done = false): Book => ({ key: `b${i}`, colour: "#4f8a2b", done });
  const day = lightAt({ altitude: 40, rising: true });
  const night = lightAt({ altitude: -20, rising: false });
  const SIZES = [
    { width: 357, height: 170, s: 0.72, ground: 170, left: 6 },
    { width: 912, height: 164, s: 0.95, ground: 164, left: 68 },
  ] as const;
  const draw = (facts: Partial<DeskFacts>, light = day, frame: SceneFrame = SIZES[0]) =>
    deskShapes(frame, light, { books: [], cards: false, idle: false, working: false, ...facts });
  const keys = (facts: Partial<DeskFacts>, light = day) => draw(facts, light).map(({ key }) => key);

  it("draws every state, light and size with whole paths", () => {
    for (const size of SIZES)
      for (const light of [day, night])
        for (const working of [true, false])
          for (const idle of [true, false]) {
            const shapes = draw({ books: [book(1), book(2, true)], cards: working, idle, working }, light, size);
            expect(new Set(shapes.map(({ key }) => key)).size).toBe(shapes.length);
            for (const { key, d } of shapes) expect(d, key).toMatch(/^M(?!.*(NaN|undefined|Infinity))/);
          }
  });

  it("piles the next book on top and the ticked ones at the bottom, five at most", () => {
    const pile = (books: Book[]) => keys({ books }).filter((key) => key.startsWith("bookb"));
    expect(pile([book(1), book(2), book(3, true)])).toEqual(["bookb3", "bookb2", "bookb1"]);
    expect(pile([1, 2, 3, 4, 5, 6, 7].map((i) => book(i)))).toEqual(["bookb5", "bookb4", "bookb3", "bookb2", "bookb1"]);
  });

  it("ticks a book that is done", () => {
    expect(keys({ books: [book(1), book(2, true)] }).filter((key) => key.startsWith("tick"))).toEqual(["tickb2"]);
  });

  it("tells two books of one module apart, and keeps a lone one in its module's colour", () => {
    const covers = (books: Book[]) =>
      draw({ books })
        .filter(({ key }) => key.startsWith("bookb"))
        .map(({ fill }) => fill);
    const [first, second, third] = covers([book(1), book(2), book(3)]);
    expect(second).not.toBe(first);
    expect(third).toBe(first);
    expect(covers([book(1), { ...book(2), colour: "#2f62c0" }])[1]).toBe(first);
  });

  it("lights the lamp in the dark alone", () => {
    expect(keys({ working: true }, night)).toContain("bulb");
    expect(keys({ working: true })).not.toContain("bulb");
  });

  it("is few layers", () => {
    expect(layersOf(draw({ books: [book(1)], working: true })).length).toBeLessThanOrEqual(3);
    expect(layersOf(draw({ idle: true })).length).toBeLessThanOrEqual(5);
  });
});
