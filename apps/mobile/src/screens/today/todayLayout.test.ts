import { describe, expect, it } from "vitest";
import { NAV_FOOTPRINT, navBar, pageEnd, REST_GAP, screenRest } from "../../ui/layout";
import { SPACE } from "../../ui/theme";
import { noticeRows } from "./notices";
import { landscapeEnds, listsFoot, navClearance, sideBySide, weekGridWidth } from "./todayLayout";

describe("Heute's layout on an iPad", () => {
  it("puts the lists beside the week in landscape and under it in portrait", () => {
    expect(sideBySide(1376)).toBe(true);
    expect(sideBySide(1180)).toBe(true);
    expect(sideBySide(1032)).toBe(false);
    expect(sideBySide(402)).toBe(false);
  });

  it("ends the week and the panel above ≡, not under it (the last rows sat under ≡ at rest, 18:09)", () => {
    // 13" iPad: ≡'s top 70 pt above the screen's bottom, the last row 16 pt above that, a 20 pt safe area.
    const screen = 1032;
    const rest = screen - 20 - REST_GAP;
    expect(rest - navClearance(86, 20)).toBe(screen - 86);
    expect(navClearance(10, 20)).toBe(0);
  });
});

describe("Heute in iPad landscape reaches the bottom margin (review 17.11.: 86 pt of empty page under the week)", () => {
  // ≡ as `useNavBar` places it: 46 pt wide, 20 pt from the right edge; its top 70 pt above the bottom with a 20 pt safe area.
  const ends = (width: number, safeBottom: number) => landscapeEnds({ width, margin: 20, gap: 12, menuLeft: width - 20 - 46, clear: navBar(safeBottom, 20).clear, safeBottom });

  it("runs the week to the bottom margin: ≡ lies over the lists' card, right of the week, at every landscape width", () => {
    // iPad Air 11" and 13", iPad Pro 11" and 13", the web's 1366 (12.9"): the week ends 297 to 355 pt left of ≡.
    for (const width of [1180, 1194, 1210, 1366, 1376]) {
      const weekRight = 20 + ((width - 40 - 12) * 2.4) / 3.4;
      expect(width - 20 - 46 - weekRight, String(width)).toBeGreaterThan(290);
      expect(ends(width, 20).week, String(width)).toBe(0);
    }
  });

  it("ends the lists' card above ≡, never under it: 16 pt over ≡'s top (≡ hung over its corner, review 17.11.)", () => {
    // 13": ≡'s top 70 pt above the screen's bottom, the rest ends 36 pt above it: the card ends 50 pt higher, 86 pt above the
    // bottom, 16 of them air above ≡.
    expect(ends(1376, 20).inset).toBe(50);
    expect(1032 - 20 - REST_GAP - ends(1376, 20).inset).toBe(1032 - navBar(20, 20).clear);
    // Without a safe area (the web), 70 pt.
    expect(ends(1366, 0).inset).toBe(70);
  });

  it("fits the page to the screen while the lists are closed: no scroll at 1366×1024 and 1376×1032 (it scrolled by 70 pt, review 17.11.)", () => {
    // The page as a keyboard page lays it out (`Screen`): what lies above it, the week's top in it (302 pt on the web), the week
    // down to the bottom margin (`screenRest`), then the page's end and the home indicator's room.
    for (const [width, height, top, safeBottom] of [
      [1366, 1024, 0, 0],
      [1376, 1032, 0, 0],
      [1376, 1032, 24, 20],
      [1366, 1024, 24, 20],
    ] as const) {
      const at = ends(width, safeBottom);
      const y = 302;
      const page = (inside: number) => top + y + screenRest({ height, top, y, safeBottom }) - at.week + pageEnd(safeBottom, 20, inside) + safeBottom;
      expect(page(at.page), `${width}×${height}`).toBeLessThanOrEqual(height);
      expect(page(at.page), `${width}×${height}`).toBeGreaterThan(height - 1);
      // Opened, the lists run down the page, and its end keeps ≡'s room again: their last row scrolls clear of ≡.
      expect(page(0) - page(at.page), `${width}×${height}`).toBe(at.inset);
    }
  });

  it("ends the week above ≡ too where ≡ would reach over it", () => {
    expect(landscapeEnds({ width: 1180, margin: 20, gap: 12, menuLeft: 800, clear: 86, safeBottom: 20 }).week).toBe(50);
  });
});

describe("the lists' column in iPad landscape: one card height for every tab, the notices at its foot above ≡ (review 17.11.)", () => {
  // The screen as the web and a 13" iPad lay it out: [width, height, safe area at the bottom]. ≡ as `NavControls` draws it, 20 pt
  // from the right and bottom edges (`useNavBar`), 50 pt with its rim; the column 20 pt from the right edge, the week's end and
  // the column's `REST_GAP` above the safe area.
  const SCREENS = [
    [1376, 1032, 0],
    [1366, 1024, 0],
    [1376, 1032, 20],
    [1180, 820, 20],
  ] as const;
  const layout = (width: number, height: number, safeBottom: number, strip: number) => {
    const bar = navBar(safeBottom, 20);
    const ends = landscapeEnds({ width, margin: 20, gap: 12, menuLeft: width - 20 - 46, clear: bar.clear, safeBottom });
    const menu = { left: width - 20 - NAV_FOOTPRINT, right: width - 20, top: height - bar.top, bottom: height - bar.bottom };
    const foot = listsFoot({ strip, clear: ends.inset - ends.week });
    const columnEnd = height - safeBottom - REST_GAP;
    const stripBottom = columnEnd - foot.stripEnd;
    return { menu, columnEnd, cardBottom: columnEnd - foot.cardEnd, strip: { top: stripBottom - strip, bottom: stripBottom, right: width - 20 } };
  };

  it("keeps the card's height whatever the tab shows: it depends on the notices and ≡ alone, never on the rows", () => {
    // Fristen, Termine and To-dos of the demo at 1376×1032 on the web: 12, 4 and 4 rows; the notices' card 103 pt (two rows).
    const at = layout(1376, 1032, 0, 103);
    // The week ends at 1016, the notices 16 pt above ≡ at 946, the card at 831 on every tab, 12 pt over them (round 5: as tall
    // as its rows, it ended at 905 on Fristen, 721 on Termine and 775 on To-dos).
    expect(at.columnEnd).toBe(1016);
    expect(at.strip.bottom).toBe(946);
    expect(at.cardBottom).toBe(831);
  });

  it("stands the notices across the column, their right edge on the card's, 16 pt above ≡ (Philip, 18.11.: edges apart)", () => {
    for (const [width, height, safe] of SCREENS) {
      const at = layout(width, height, safe, 103);
      const said = `${width}×${height}, safe area ${safe}`;
      expect(at.strip.right, said).toBe(width - 20);
      expect(at.menu.top - at.strip.bottom, said).toBe(SPACE.l);
      expect(at.menu.right, said).toBe(at.strip.right);
    }
    // 1376×1032 on the web: the strip 389 pt wide, the column's width, where left of ≡ it was 323.
    const web = layout(1376, 1032, 0, 103);
    const columnLeft = 20 + ((1376 - 40 - 12) * 2.4) / 3.4 + 12;
    expect(Math.round(web.strip.right - columnLeft)).toBe(389);
    expect(web.menu).toEqual({ left: 1306, right: 1356, top: 962, bottom: 1012 });
  });

  it("ends the card at least 16 pt above ≡ and 12 pt above the notices, with two, one or no notices", () => {
    for (const [width, height, safe] of SCREENS) {
      for (const strip of [103, 52, 0]) {
        const at = layout(width, height, safe, strip);
        const said = `${width}×${height}, safe area ${safe}, notices ${strip} pt`;
        expect(at.menu.top - at.cardBottom, said).toBeGreaterThanOrEqual(SPACE.l);
        if (strip) expect(at.strip.top - at.cardBottom, said).toBeGreaterThanOrEqual(SPACE.m);
      }
      // Two notices are taller than ≡ and its clearance: the card ends exactly 12 pt over them.
      const two = layout(width, height, safe, 103);
      expect(two.strip.top - two.cardBottom).toBe(SPACE.m);
    }
  });

  it("keeps the card's height with two, one or no notices: both rows always stand, a zero one muted (review 17.11.)", () => {
    // The notices' card as the web measures it: a row with a meta line 52 pt, one without 48, a hairline between them and the
    // frame's two. Without notices the card ended 45 pt lower (946 at 1376×1032) and the row beside ≡ stood empty; with one,
    // 18 pt over it.
    const strip = (list: ReturnType<typeof noticeRows>) => list.reduce((sum, row, i) => sum + (row.meta ? 52 : 48) + (i ? 1 : 0), 2);
    const notices = (ilias: number, newDocuments: number) => noticeRows({ groups: [], ilias, newDocuments, today: "2026-11-16", always: true });
    const two = notices(2, 7);
    expect(strip(two)).toBe(103);
    for (const [width, height, safe] of SCREENS) {
      const at = layout(width, height, safe, strip(two));
      for (const [ilias, docs] of [
        [2, 0],
        [0, 7],
        [0, 0],
      ] as const) {
        const said = `${width}×${height}, safe area ${safe}, ${ilias} changes, ${docs} new documents`;
        const rows = notices(ilias, docs);
        expect(rows.length, said).toBe(2);
        const now = layout(width, height, safe, strip(rows));
        expect(now.cardBottom, said).toBe(at.cardBottom);
        expect(now.strip.top - now.cardBottom, said).toBe(SPACE.m);
      }
    }
    expect(layout(1376, 1032, 0, strip(notices(0, 0))).cardBottom).toBe(831);
  });
});

describe("the week grid's first frame", () => {
  it("knows the grid's width before it is measured, so no week is drawn without its sessions (review o2)", () => {
    // 13" iPad landscape: 20 pt margins, the week 2.4 parts of the row beside the lists, 12 pt between, 16 pt padding.
    expect(weekGridWidth({ width: 1376, margin: 20, pad: 16, gap: 12, landscape: true })).toBe(901);
    // iPhone: the card across the page.
    expect(weekGridWidth({ width: 402, margin: 8, pad: 12, gap: 8, landscape: false })).toBe(361);
  });
});
