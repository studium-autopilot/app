import { bundledCatalog, type TodayPick } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { textWidth } from "../../../ui/text";
import { layersOf } from "../scene/drawing";
import { lightAt } from "../scene/light";
import { booksOf, deskView, type DeskInput } from "./deskModel";
import { deskFrame, deskShapes, type DeskFacts } from "./deskShapes";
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

  it("are today's rows by their short names, the open ones first", () => {
    const plan = { today: [pick("a", "S100"), pick("b", null)], done: [pick("c", "B180")] };
    const books = booksOf(plan, bundledCatalog(), (code) => code ?? "grey");
    expect(books.map(({ colour, done }) => [colour, done])).toEqual([
      ["S100", false],
      ["grey", false],
      ["B180", true],
    ]);
    expect(books[1]?.name).toBe("To-do");
  });
});

describe("the picture", () => {
  const book = (i: number, done = false): Book => ({ key: `b${i}`, name: `Modul ${i}`, colour: "#4f8a2b", done });
  const day = lightAt({ altitude: 40, rising: true });
  const night = lightAt({ altitude: -20, rising: false });
  const draw = (facts: Partial<DeskFacts>, [width, height]: readonly [number, number] = [357, 116], light = day) =>
    deskShapes(deskFrame(width, height), light, { books: [], cards: false, idle: false, working: false, ...facts });

  it("draws every state, light and size with whole paths", () => {
    for (const size of [
      [357, 116],
      [250, 178],
      [980, 176],
    ] as const)
      for (const light of [day, night])
        for (const working of [true, false])
          for (const idle of [true, false]) {
            const { shapes } = draw({ books: [book(1), book(2, true)], cards: working, idle, working }, size, light);
            expect(new Set(shapes.map(({ key }) => key)).size).toBe(shapes.length);
            for (const { key, d } of shapes) expect(d, key).toMatch(/^M(?!.*(NaN|undefined|Infinity))/);
          }
  });

  it("draws nothing endless for a page out of sight", () => {
    expect(draw({ books: [book(1)] }, [0, 0]).shapes.length).toBeGreaterThan(0);
  });

  it("piles the next book on top and the ticked ones at the bottom, five at most", () => {
    const { labels } = draw({ books: [book(1), book(2), book(3, true)] });
    const fromTop = [...labels].sort((a, b) => a.y - b.y).map(({ text }) => text);
    expect(fromTop).toEqual(["Modul 1", "Modul 2", "Modul 3 ✓"]);
    expect(draw({ books: [1, 2, 3, 4, 5, 6, 7].map((i) => book(i)) }).labels.map(({ key }) => key)).toEqual([
      "b5",
      "b4",
      "b3",
      "b2",
      "b1",
    ]);
  });

  it("keeps a long name between its book's bands", () => {
    const { labels } = draw({ books: [{ ...book(1), name: "Jahresabschluss" }] });
    expect(textWidth("Jahresabschluss", "semibold", labels[0]?.size)).toBeLessThan(60);
    expect(draw({ books: [{ ...book(1), name: "Mathe" }] }).labels[0]?.size).toBe(8.8);
  });

  it("tells two books of one module apart, and keeps a lone one in its module's colour", () => {
    const covers = (books: Book[]) =>
      draw({ books })
        .shapes.filter(({ key }) => key.startsWith("bookb"))
        .map(({ fill }) => fill);
    const [first, second, third] = covers([book(1), book(2), book(3)]);
    expect(second).not.toBe(first);
    expect(third).toBe(first);
    expect(covers([book(1), { ...book(2), colour: "#2f62c0" }])[1]).toBe(first);
  });

  it("has the desk beside the words on a phone and under them in an upright iPad's third", () => {
    expect(deskFrame(357, 116).under).toBe(false);
    expect(deskFrame(250, 178).under).toBe(true);
    expect(deskFrame(316, 176).under).toBe(true);
    // Five books end below the words.
    const { labels } = draw({ books: [1, 2, 3, 4, 5].map((i) => book(i)) }, [250, 178]);
    expect(Math.min(...labels.map(({ y }) => y))).toBeGreaterThan(85);
  });

  it("is few layers", () => {
    expect(layersOf(draw({ books: [book(1)], working: true }).shapes).length).toBeLessThanOrEqual(3);
    expect(layersOf(draw({ idle: true }).shapes).length).toBeLessThanOrEqual(5);
  });
});
