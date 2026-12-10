import { describe, expect, it } from "vitest";
import { balanceColumns, evenColumns } from "./columnBalance";

describe("balanceColumns", () => {
  it("places the tallest first, each into the shortest column, and keeps the list's order inside a column", () => {
    expect(balanceColumns([10, 6, 4, 3, 5, 2, 4], 3)).toEqual([
      [0, 5],
      [1, 6],
      [2, 3, 4],
    ]);
  });

  it("evens out the seven offices of Kontakte that the list's order left a card short (their measured heights)", () => {
    const heights = [310, 400, 242, 242, 219, 320, 340];
    const length = (column: number[]) => column.reduce((sum, i) => sum + heights[i]!, 0);
    const columns = balanceColumns(heights, 3);
    expect(columns[0]?.[0]).toBe(0);
    expect(Math.max(...columns.map(length)) - Math.min(...columns.map(length))).toBeLessThan(200);
  });

  it("uses every column before stacking, and one column keeps the order", () => {
    expect(balanceColumns([1, 1], 3)).toEqual([[0], [1], []]);
    expect(balanceColumns([3, 3, 3], 1)).toEqual([[0, 1, 2]]);
  });
});

describe("evenColumns", () => {
  const length = (heights: readonly number[]) => (column: number[]) => column.reduce((sum, i) => sum + heights[i]!, 0);

  it("ends Kontakte's three office columns 86 pt apart where tallest-first left 177, the short one last (review o3: measured cards)", () => {
    // Studienfachberatung, Prüfungsamt, Auslandsstudium, Sekretariat, International Office, Zentrale Studienberatung, Fachschaft,
    // each with the 12 pt gap under it.
    const heights = [286, 392, 253, 293, 189, 273, 208].map((h) => h + 12);
    const spread = (columns: number[][]) => Math.max(...columns.map(length(heights))) - Math.min(...columns.map(length(heights)));
    expect(spread(balanceColumns(heights, 3))).toBeGreaterThan(170);
    const columns = evenColumns(heights, 3);
    expect(spread(columns)).toBeLessThan(90);
    expect(Math.max(...columns.map(length(heights)))).toBe(689);
    // The short column ([Studienfachberatung, Sekretariat]) goes right, where it reads as the list's end.
    expect(columns.map(length(heights))).toEqual([689, 686, 603]);
    expect(columns[2]).toEqual([0, 3]);
  });

  it("keeps the list's order inside a column and the columns by their first item", () => {
    expect(evenColumns([4, 4, 2, 2], 2)).toEqual([
      [0, 2],
      [1, 3],
    ]);
  });

  it("uses every column before stacking; no items, empty columns", () => {
    expect(evenColumns([5, 1], 3)).toEqual([[0], [1], []]);
    expect(evenColumns([], 2)).toEqual([[], []]);
    expect(evenColumns([3, 3, 3], 1)).toEqual([[0, 1, 2]]);
  });

  it("keeps the list's order where no column is clearly the shortest", () => {
    expect(evenColumns([10, 10, 10, 9], 2)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it("splits more items than it can try every split of as balanceColumns does", () => {
    const many = Array.from({ length: 14 }, (_, i) => 10 + (i % 5));
    expect(evenColumns(many, 3)).toEqual(balanceColumns(many, 3));
  });
});
