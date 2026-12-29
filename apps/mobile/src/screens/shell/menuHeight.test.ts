import { describe, expect, it } from "vitest";
import { drawnRows, menuHeight, moduleLabel, numberRoom, pageRoom, type RowSpan } from "./menuHeight";

/** Rows a tap high from the list's inset (8 pt), one after the other. */
const rowsOf = (count: number): RowSpan[] =>
  Array.from({ length: count }, (_, i) => ({ top: 8 + 44 * i, end: 8 + 44 * (i + 1) }));

describe("drawnRows", () => {
  it("fits the rows to the list as drawn where it measured these rows", () => {
    const rows = rowsOf(10);
    const fitted = drawnRows(rows, { height: menuHeight(rows) + 20, rows: 10 });
    expect(menuHeight(fitted)).toBeCloseTo(menuHeight(rows) + 20);
  });

  it("keeps unfolded rows as they are while the list as drawn is still the folded one (14.12.)", () => {
    const folded = rowsOf(10);
    const unfolded = rowsOf(16);
    // Squeezed into the folded list's height, the panel stayed short a frame while the six modules had come.
    expect(drawnRows(unfolded, { height: menuHeight(folded), rows: 10 })).toBe(unfolded);
  });

  it("keeps folded rows as they are while the list as drawn is still the unfolded one", () => {
    const folded = rowsOf(10);
    // Stretched over the unfolded list's height, the glass stood a frame with no rows at its foot.
    expect(drawnRows(folded, { height: menuHeight(rowsOf(16)), rows: 16 })).toBe(folded);
  });

  it("keeps the rows before the list was measured", () => {
    const rows = rowsOf(10);
    expect(drawnRows(rows, null)).toBe(rows);
  });
});

describe("moduleLabel", () => {
  const PANEL = 300;

  it("keeps a module's code beside its name at the default text size, also before a number", () => {
    expect(moduleLabel("E210", "Mikro II", pageRoom(PANEL) - numberRoom(12))).toBe("E210 Mikro II");
  });

  it("gives the code a line of its own where a large text and the number leave the name no room", () => {
    expect(moduleLabel("E210", "Mikro II", pageRoom(PANEL) - numberRoom(1, 2), 2)).toBe("E210\nMikro II");
    // Without a number the same row has the room.
    const tight = 320;
    expect(moduleLabel("E210", "Mikro II", pageRoom(tight) - numberRoom(0, 2), 2)).toBe("E210 Mikro II");
    expect(moduleLabel("E210", "Mikro II", pageRoom(tight) - numberRoom(1, 2), 2)).toBe("E210\nMikro II");
    // A name that breaks at its own spaces needs no line for the code.
    expect(moduleLabel("B290", "Global Strategy", pageRoom(420), 2)).toBe("B290 Global Strategy");
  });
});
