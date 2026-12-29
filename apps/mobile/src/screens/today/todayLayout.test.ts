import { describe, expect, it } from "vitest";
import { NAV_BUTTON, navBar, pageEnd, REST_GAP, SPACE } from "../../ui/tokens";
import { landscapeEnds, listsFoot, tileWeights } from "./todayLayout";

/** Heute's ends on an iPad in landscape `width` points wide, with the home indicator's 20 pt and the page's 20 pt margin. */
function ipad(width: number) {
  const safeBottom = 20;
  const margin = 20;
  const bar = navBar(safeBottom, 20);
  const ends = landscapeEnds({
    width,
    margin,
    gap: SPACE.m,
    menuLeft: width - 20 - NAV_BUTTON,
    clear: bar.clear,
    safeBottom,
  });
  // The rest (`screenRest`) ends `REST_GAP` over the safe area; each end lies that far above the screen's bottom edge, plus its own.
  const rest = safeBottom + REST_GAP;
  return { ends, bar, margin, safeBottom, weekEnd: rest + ends.week, listsEnd: rest + ends.inset };
}

describe("landscapeEnds", () => {
  it.each([1376, 1180])(
    "ends the week as far above the bottom edge as the page's sides are in (%i pt wide; it was 36 beside 20)",
    (width) => {
      const { weekEnd, margin } = ipad(width);
      expect(weekEnd).toBe(margin);
    },
  );

  it("ends the lists 16 pt above ≡, never under it", () => {
    const { listsEnd, bar } = ipad(1376);
    expect(listsEnd).toBe(bar.clear);
    expect(listsEnd).toBe(bar.top + SPACE.l);
  });

  it("lets the page end at the week, so the closed lists' screen doesn't scroll by the room it keeps for ≡", () => {
    const { ends, safeBottom } = ipad(1376);
    expect(pageEnd(safeBottom, 20, ends.page)).toBe(0);
  });

  it("ends the week above ≡ as well where ≡ would reach over it", () => {
    const bar = navBar(20, 20);
    const ends = landscapeEnds({
      width: 1376,
      margin: 20,
      gap: SPACE.m,
      menuLeft: 900,
      clear: bar.clear,
      safeBottom: 20,
    });
    expect(ends.week).toBe(ends.inset);
    expect(ends.page).toBe(0);
  });

  it("puts the notices' strip above ≡ and the lists' card a gap above the strip", () => {
    const { ends } = ipad(1376);
    const foot = listsFoot({ strip: 100, clear: ends.inset - ends.week });
    expect(foot.stripEnd).toBe(ends.inset - ends.week);
    expect(foot.cardEnd).toBe(foot.stripEnd + 100 + SPACE.m);
  });
});

describe("pageEnd", () => {
  it("keeps ≡'s room under a page's last block, less what the block keeps itself, and never less than nothing", () => {
    const room = navBar(20, 20).clear - 20;
    expect(pageEnd(20, 20)).toBe(room);
    expect(pageEnd(20, 20, 50)).toBe(room - 50);
    expect(pageEnd(20, 20, room + 10)).toBe(0);
  });
});

describe("tileWeights", () => {
  /** The narrowest tile's width in a row of five, 12 pt apart, on a page with margins of 20. */
  const narrowest = (page: number, fontScale: number) => {
    const weights = tileWeights(false, page, fontScale);
    return (page - 40 - 4 * SPACE.m) / weights.reduce((sum, weight) => sum + weight, 0);
  };

  it("gives the deadline the larger share, and with larger text leaves the exam's day its line", () => {
    expect(tileWeights(false, 1032, 1)[0]).toBe(1.6);
    expect(narrowest(1150, 1.35)).toBeGreaterThan(200);
  });
});
