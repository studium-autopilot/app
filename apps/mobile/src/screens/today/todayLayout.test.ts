import { describe, expect, it } from "vitest";
import { pageEnd, REST_GAP, screenRest, SPACE } from "../../ui/tokens";
import { listsFoot, tileWeights, weekEnd } from "./todayLayout";

describe("weekEnd", () => {
  it.each([
    ["an iPad's home indicator", 20],
    ["a Windows window without one", 0],
    ["a deeper safe area", 34],
  ])("ends the week at the page's margin above the bottom edge, and the page there too: %s", (_, safeBottom) => {
    const margin = 20;
    const end = weekEnd({ margin, safeBottom });
    const height = 1032;
    const y = 300;
    const weekBottom = y + screenRest({ height, top: 0, y, safeBottom }) - end;
    expect(height - weekBottom).toBe(Math.max(margin, safeBottom));
    // The page is as tall as the screen, so it doesn't scroll.
    expect(weekBottom + pageEnd(safeBottom, 0, -end) + safeBottom).toBe(height);
  });
});

describe("listsFoot", () => {
  it("ends the lists' card with the week, or a gap above the notices' strip", () => {
    expect(listsFoot(0)).toEqual({ cardEnd: 0, stripEnd: 0 });
    expect(listsFoot(100)).toEqual({ cardEnd: 100 + SPACE.m, stripEnd: 0 });
  });
});

describe("pageEnd", () => {
  it("keeps the bar's room under a page's last block, less what the block keeps itself, and never less than nothing", () => {
    expect(pageEnd(34, 96)).toBe(62);
    expect(pageEnd(34, 96, 50)).toBe(12);
    expect(pageEnd(34, 96, 80)).toBe(0);
  });

  it("keeps the same small room as the screen's rest where nothing floats over the page", () => {
    expect(pageEnd(20, 0)).toBe(REST_GAP);
  });
});

describe("tileWeights", () => {
  /** The narrowest tile's width in a row of five, 12 pt apart, on a page with margins of 20. */
  const narrowest = (page: number, fontScale: number) => {
    const weights = tileWeights(false, page, fontScale);
    return (page - 40 - 4 * SPACE.m) / weights.reduce((sum, weight) => sum + weight, 0);
  };

  it("leaves the exam's day its line beside the sidebar on an iPad held upright and with larger text", () => {
    expect(narrowest(948, 1)).toBeGreaterThan(160);
    expect(narrowest(1150, 1.35)).toBeGreaterThan(200);
    expect(tileWeights(false, 1150, 1)[0]).toBe(1.6);
  });
});
