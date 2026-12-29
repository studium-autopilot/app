import { describe, expect, it } from "vitest";
import { NAV_BUTTON, navBar, pageEnd, REST_GAP, SPACE } from "../../ui/tokens";
import { pictureWidth, landscapeEnds, leadWidth, listsFoot, weekGridWidth } from "./todayLayout";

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

describe("leadWidth", () => {
  it("is the river's as wide as the week under it, in either orientation", () => {
    for (const [width, landscape] of [
      [1366, true],
      [1032, false],
      [393, false],
    ] as const) {
      const card = leadWidth({ width, margin: 16, gap: SPACE.m, landscape });
      const grid = weekGridWidth({ width, margin: 16, pad: 16, gap: SPACE.m, landscape });
      expect(card - 2 * 16 - 1 - grid).toBeLessThanOrEqual(1);
    }
  });
});

describe("pictureWidth", () => {
  it("is the tile's in each layout, so the picture stands right in its first frame", () => {
    expect(pictureWidth({ width: 393, margin: 8, regular: false, landscape: false })).toBe(184);
    expect(pictureWidth({ width: 1032, margin: 20, regular: true, landscape: false })).toBe(322);
    const { width, margin } = { width: 1366, margin: 20 };
    const river = leadWidth({ width, margin, gap: SPACE.m, landscape: true });
    const column = width - 2 * margin - SPACE.m - river;
    expect(pictureWidth({ width, margin, regular: true, landscape: true })).toBe(Math.floor((column - SPACE.m) / 2));
  });
});
