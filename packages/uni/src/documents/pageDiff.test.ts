import { describe, expect, it } from "vitest";
import { changedPageRanges, changedPages, pageKeys } from "./pageDiff";

const diff = (before: string[], after: string[]) => changedPages(pageKeys(before), pageKeys(after));

describe("pageDiff", () => {
  it("marks only inserted/changed slides despite shifted page numbers and header dates", () => {
    const before = Array.from({ length: 6 }, (_, i) => `Folie ${i + 1}\nInhalt ${i}\n${i + 1} / 6`);
    const after = [...before.slice(0, 2), "Neue Folie", ...before.slice(2)].map((t, i) =>
      t.replace(/\d+ \/ 6$/, `${i + 1} / 7`),
    );
    expect(diff(before, after)).toEqual({ changed: [3], removed: 0 });
    const exam = (date: string) =>
      `Statistik I\nOrganisatorisches\nKlausur\nam ${date} um 10 Uhr\nim Kupferbau\nProf. Muster\n3 / 20`;
    expect(diff([exam("12.02.2027")], [exam("19.02.2027")]).changed).toEqual([1]);
    expect(diff([`12.10.2026\n${exam("12.02.2027")}`], [`19.10.2026\n${exam("12.02.2027")}`]).changed).toEqual([]);
    expect(diff(before, before.slice(0, 4))).toEqual({ changed: [], removed: 2 });
  });

  it("joins neighbouring pages into ranges", () => {
    expect(changedPageRanges([7, 5, 6, 9, 9])).toEqual([
      { from: 5, to: 7 },
      { from: 9, to: 9 },
    ]);
  });
});
