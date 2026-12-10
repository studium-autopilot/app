import { describe, expect, it } from "vitest";
import { changedPageRanges, changedPages, normalizePageText, pageKeys } from "./pageDiff";

const slides = (count: number, footer: (page: number, total: number) => string) =>
  Array.from({ length: count }, (_, index) => `Folie über Thema ${String.fromCharCode(65 + index)}\nInhalt ${index}\n${footer(index + 1, count)}`);
const diff = (before: string[], after: string[]) => changedPages(pageKeys(before), pageKeys(after));

describe("changedPages", () => {
  it("marks only an inserted slide, although every footer number moved", () => {
    const before = slides(20, (page, total) => `${page} / ${total}`);
    const after = [...before.slice(0, 4), "Neue Folie mit Beispiel", ...before.slice(4)].map((text, index) =>
      text.replace(/\d+ \/ 20$/, `${index + 1} / 21`));
    expect(diff(before, after)).toEqual({ changed: [5], removed: 0 });
  });

  it("ignores dates, 'Seite n von m', 'Folie n' and the page's own number", () => {
    const before = slides(3, (page) => `Seite ${page} von 3 · 12.10.2026`);
    const after = slides(3, (page) => `Seite ${page} von 4 · 19. Oktober 2026`);
    expect(diff(before, after).changed).toEqual([]);
    expect(diff(["Folie 1 Einleitung", "2\nZiele"], ["Slide 1 Einleitung", "Ziele\n2"]).changed).toEqual([]);
  });

  it("sees a changed date in a slide's body, not only in its header or footer", () => {
    const exam = (date: string) => `Statistik I\nOrganisatorisches\nKlausur\nam ${date} um 10 Uhr\nim Kupferbau\nProf. Muster\n3 / 20`;
    expect(diff([exam("12.02.2027")], [exam("19.02.2027")]).changed).toEqual([1]);
    expect(diff([`12.10.2026\n${exam("12.02.2027")}`], [`19.10.2026\n${exam("12.02.2027")}`]).changed).toEqual([]);
  });

  it("finds a typo fix, appended pages and removed ones", () => {
    const before = slides(5, () => "");
    const fixed = before.map((text, index) => (index === 2 ? text.replace("Inhalt", "Inhallt") : text));
    expect(diff(fixed, before)).toEqual({ changed: [3], removed: 0 });
    expect(diff(before, [...before, "Anhang A", "Anhang B"])).toEqual({ changed: [6, 7], removed: 0 });
    expect(diff(before, before.slice(0, 3))).toEqual({ changed: [], removed: 2 });
  });

  it("joins hyphenated line breaks and folds case", () => {
    expect(normalizePageText("Das Verfah-\nren IST gut", 9)).toBe(normalizePageText("das Verfahren ist gut", 9));
    expect(normalizePageText("Ost-\nWest", 1)).toBe("ost west");
  });
});

describe("changedPageRanges", () => {
  it("joins neighbouring pages", () => {
    expect(changedPageRanges([7, 5, 6, 9, 9])).toEqual([{ from: 5, to: 7 }, { from: 9, to: 9 }]);
    expect(changedPageRanges([])).toEqual([]);
  });
});
