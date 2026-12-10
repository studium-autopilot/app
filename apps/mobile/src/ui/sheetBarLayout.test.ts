import { describe, expect, it } from "vitest";
import { sheetBarLayout, sheetBarParts, titleLines, titleWords } from "./sheetBarLayout";
import { textWidth } from "./textWidth";

const bar = { start: 80, end: 90, words: [60], space: 4, gap: 8, action: true };
// "Abbrechen" and "Hinzufügen" at twice the size (34 pt), as `textWidth` estimates them.
const twice = { ...bar, start: 168.3, end: 189.2 };

/**
 * The row as `SheetBar` draws it (`sheetBarParts`, here with widths for elements): its parts (a title as wide as its longest word,
 * the ends 2 % under the estimate) and a gap between each two.
 */
function drawn(room: typeof bar & { width: number }): number {
  const title = Math.max(...room.words);
  const { row } = sheetBarParts(sheetBarLayout(room), { cancels: true, close: room.start * 0.98, title, action: room.end * 0.98, empty: () => 0 });
  return row.reduce((sum, { element }) => sum + element, 0) + (row.length - 1) * room.gap;
}

/** The bar's elements by name, so a test reads which one stands where. */
const named = (cancels: boolean, action: boolean) => ({ cancels, close: "close", title: "title", action: action ? "action" : null, empty: () => "empty" });
const parts = (drawn: { row: Array<{ part: string; element: string }> }) => drawn.row.map(({ part, element }) => `${part}:${element}`);

describe("sheetBarLayout", () => {
  it("keeps buttons and title in one row where all fit", () => {
    expect(sheetBarLayout({ ...bar, width: 343 })).toBe("row");
  });

  it("puts the title under the buttons where its longest word doesn't fit between them", () => {
    expect(sheetBarLayout({ ...bar, width: 220 })).toBe("under");
  });

  it("puts the title under the buttons where its words need more lines than the row has, though each word fits", () => {
    // "Quellen und Interessen" beside "Fertig" at twice the size (34 pt), as `SheetBar` measures it: on a 387–399 pt phone
    // "Interessen" fits between the ends, but the three words take three lines, and the row's two drew "Quellen / und …".
    const size = 34;
    const quellen = {
      start: 72,
      end: textWidth("Fertig", "semibold", size),
      words: ["Quellen", "und", "Interessen"].map((word) => textWidth(word, "semibold", size)),
      space: textWidth(" ", "semibold", size),
      gap: 8,
      action: false,
    };
    for (const phone of [387, 393, 399]) {
      const width = phone - 32;
      const room = width - quellen.start - quellen.end - 2 * quellen.gap;
      expect(Math.max(...quellen.words)).toBeLessThanOrEqual(room);
      expect(sheetBarLayout({ ...quellen, width })).toBe("under");
    }
    // Where its words share two lines, it stays in the row: an iPad's sheet.
    expect(sheetBarLayout({ ...quellen, width: 540 })).toBe("row");
  });

  it("counts a module code and the word it is bound to as one word (F5-1)", () => {
    // `Txt` binds the code to the next word with a no-break space; counted apart, the bar kept the title in the row though the
    // bound pair fits no line there, and on the web "B220 Marketing Fer" pushed "Fertig" out of the window.
    const fertig = (size: number, phone: number, title: string) =>
      sheetBarLayout({ width: phone - 32, start: 72, end: Math.max(72, textWidth("Fertig", "semibold", size)), gap: 8, action: false, ...titleWords(title, size) });
    expect(fertig(34, 393, "E210 Mikro II")).toBe("under");
    expect(fertig(17, 320, "B220 Marketing")).toBe("under");
    // The pair alone, as `Txt` draws it, is wider than the room between the ends.
    const { words } = titleWords("B220 Marketing", 17);
    expect(words).toHaveLength(1);
    expect(words[0]).toBeGreaterThan(320 - 32 - 72 - 72 - 16);
    // Where the pair fits, the title stays in the row.
    expect(fertig(17, 393, "B220 Marketing")).toBe("row");
  });

  it("puts the action on its own line where the two buttons don't fit side by side", () => {
    // Phones of 320, 375 and 390 pt, the bar 32 pt narrower: about 358 pt drawn don't fit.
    for (const width of [288, 343, 358]) expect(sheetBarLayout({ ...twice, width })).toBe("stacked");
  });

  it("keeps both buttons in the row where SF Pro draws them side by side, though the estimate runs 2 % over (393 pt phone)", () => {
    expect(sheetBarLayout({ ...twice, width: 361 })).toBe("under");
  });

  it("moves nothing but the title where the right end is no action", () => {
    expect(sheetBarLayout({ ...twice, width: 288, action: false })).toBe("under");
  });

  it("draws a row no wider than the bar, with as many gaps as the layout counts (a 393 pt phone at twice the size)", () => {
    // An empty title slot between the ends put a second gap in the row: 350 + 16 pt in 361, "Hinzufügen" 5 pt into the margin.
    for (const width of [220, 288, 343, 358, 361, 400, 600]) {
      for (const room of [bar, twice]) expect(drawn({ ...room, width })).toBeLessThanOrEqual(width);
    }
  });

  it("draws the title between the ends in the row: the cancel, the title, the action or else an empty end", () => {
    expect(parts(sheetBarParts("row", named(true, true)))).toEqual(["start:close", "title:title", "end:action"]);
    expect(parts(sheetBarParts("row", named(true, false)))).toEqual(["start:close", "title:title", "end:empty"]);
    // A plain close ("Fertig") on the right, an empty start keeping the title centred.
    expect(parts(sheetBarParts("row", named(false, false)))).toEqual(["start:empty", "title:title", "end:close"]);
    expect(sheetBarParts("row", named(true, true))).toMatchObject({ ownLine: null, under: null });
  });

  it("draws the two ends alone in the row where the title is under, no empty slot between them (F2R3-1)", () => {
    // A slot of its own between the ends put a second gap in the row, and "Hinzufügen" ran 5 pt into a 393 pt phone's margin.
    const under = sheetBarParts("under", named(true, true));
    expect(parts(under)).toEqual(["start:close", "end:action"]);
    expect(under).toMatchObject({ ownLine: null, under: "title" });
    expect(parts(sheetBarParts("under", named(false, false)))).toEqual(["start:empty", "end:close"]);
  });

  it("draws the cancel alone in the row where the action is stacked, the action and the title on lines of their own", () => {
    const stacked = sheetBarParts("stacked", named(true, true));
    expect(parts(stacked)).toEqual(["start:close"]);
    expect(stacked).toMatchObject({ ownLine: "action", under: "title" });
  });
});

describe("titleLines", () => {
  it("fills a line while the next word fits after a space, then starts the next", () => {
    expect(titleLines([50, 30, 40], 5, 100)).toBe(2);
    expect(titleLines([50, 30, 40], 5, 85)).toBe(2);
    expect(titleLines([50, 30, 40], 5, 84)).toBe(2);
    expect(titleLines([50, 30, 40], 5, 74)).toBe(3);
    expect(titleLines([50, 30, 40], 5, 130)).toBe(1);
  });

  it("counts a word wider than the line as no fit at all", () => {
    expect(titleLines([50, 120], 5, 100)).toBe(Infinity);
  });
});
