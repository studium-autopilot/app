import { describe, expect, it } from "vitest";
import { SPACE, TAP } from "../../ui/theme";
import { textWidth } from "../../ui/textWidth";
import {
  bodyLine, codeColumn, fitRows, hidesRows, lineMiddles, measuredRows, MENU_PADDING, menuHeight, menuRows, menuWidth, moduleRoom, pageRoom,
  rowLabel, sheetHeight, shownHeight, type RowSpan,
} from "./menuHeight";

/** The list's pages above the modules: the study's 8, then Mensa and Kontakte & Orte. */
const PAGE_ROWS = 10;
/** The modules' code column at the default text size. */
const CODE_COLUMN = 44;
/** A divider between the list's groups, 8 pt above and below its line, as drawn. */
const DIVIDER = 17;
/** The iPad panel's width at the usual text sizes. */
const PANEL = 300;
/** How far row `i` ends below the one before it. */
const step = (rows: readonly RowSpan[], i: number) => (rows[i]?.end ?? NaN) - (rows[i - 1]?.end ?? 0);
/** Halfway through a row. */
const middle = ({ top, end }: RowSpan) => (top + end) / 2;
/** Row `i`, or one that matches nothing. */
const nth = (rows: readonly RowSpan[], i: number): RowSpan => rows.at(i) ?? { top: NaN, end: NaN };
/** The middles of every line of text in the list, lines `line` pt high. */
const middles = (rows: readonly RowSpan[], line: number) => rows.flatMap((row) => lineMiddles(row, line));
/**
 * The list as drawn on web at an accessibility size, the modules folded: pages `page` pt high, those named in `two` over two
 * lines of `line` pt, the dividers 17 pt.
 */
function drawnList(page: number, line: number, two: readonly number[]) {
  const height = (i: number) => (two.includes(i) ? 2 * line + 2 * SPACE.xs : page);
  return measuredRows([
    ...Array.from({ length: PAGE_ROWS }, (_, i) => ({ height: height(i), row: true })),
    { height: DIVIDER, row: false },
    { height: page, row: true },
    { height: DIVIDER, row: false },
    { height: height(PAGE_ROWS + 1), row: true },
  ]) ?? [];
}

describe("the ≡ list", () => {
  it("keeps a row one tap high while its name fits on a line", () => {
    // The pages, the Module row and two modules under its divider, Einstellungen under the last.
    expect(menuHeight(menuRows(["Mathe", "Jahresabschluss"], 300))).toBe(2 * MENU_PADDING + PAGE_ROWS * TAP + 2 * DIVIDER + 4 * TAP);
  });

  it("ends with Einstellungen, with or without modules", () => {
    // 11.11.2026, Philip: "Settings doesn't need own icon, can be section in navigation drawer." The list grew by that row, so
    // the popover and the sheet would have hidden it behind a scroll.
    const none = menuRows([], 300);
    expect(none).toHaveLength(PAGE_ROWS + 1);
    expect(menuHeight(none)).toBe(2 * MENU_PADDING + PAGE_ROWS * TAP + DIVIDER + TAP);
    expect(step(menuRows(["Mathe"], 300), PAGE_ROWS + 2)).toBe(DIVIDER + TAP);
  });

  it("folds the semester's modules into the Module row, so the closed list fits an iPhone SE without scrolling", () => {
    // Philip, 20.11.2026: the modules took 4-5 lines of the list; he chose a folded "Module" row over the other mock-ups.
    const philip = ["BWL", "Jahresabschluss", "VWL", "Mathe", "Datenanalyse", "Mathematisches Propädeutikum für Wirtschaftswissenschaftler"];
    const folded = menuRows(philip, 375, 1, CODE_COLUMN, false);
    expect(folded).toHaveLength(PAGE_ROWS + 2);
    expect(step(folded, PAGE_ROWS)).toBe(DIVIDER + TAP);
    // An iPhone SE (375 x 667 pt, 20 pt status bar, no home indicator), one page per line as everywhere (Philip, 18.11.: the
    // pages two to a line "looks weird"): the folded list still shows whole.
    expect(sheetHeight(folded, bodyLine(), 667, 20, 0)).toBe(menuHeight(folded) + SPACE.l);
    expect(sheetHeight(menuRows(philip, 375), bodyLine(), 667, 20, 0)).toBeLessThanOrEqual(667 - 20 - TAP);
  });

  it("makes room for a name that wraps instead of cutting it with …", () => {
    // 11.11.2026: 1,181 of 1,247 modules have no short name, so the list cut a title like this one on one line with "…".
    const title = "Current Topics in Financial Accounting and Financial Analysis";
    expect(menuHeight(menuRows([title], 300))).toBeGreaterThan(menuHeight(menuRows(["Mathe"], 300)));
    // The iPhone sheet is as wide as the screen: fewer lines there.
    expect(menuHeight(menuRows([title], 402))).toBeLessThan(menuHeight(menuRows([title], 300)));
  });

  it("grows a page's row with the text size too, not only a module's", () => {
    // 18.11.: page rows stayed 44 pt in the estimate; drawn at AX3 and AX5 they are 61 and 78 pt.
    const ax5 = menuRows([], 393, 3.12);
    expect(step(ax5, 1)).toBeGreaterThan(TAP);
    expect(step(ax5, 1)).toBeGreaterThanOrEqual(22 * 3.12);
    expect(step(menuRows([], 393, 1), 1)).toBe(TAP);
  });

  it("takes the rows from the parts as drawn, once every part has been measured, the dividers between them", () => {
    const part = (height: number | undefined, row = true) => ({ height, row });
    expect(measuredRows([part(61), part(61), part(34, false), part(70), part(17, false), part(61)])).toEqual([
      { top: 8, end: 8 + 61 },
      { top: 8 + 61, end: 8 + 122 },
      { top: 8 + 156, end: 8 + 226 },
      { top: 8 + 243, end: 8 + 304 },
    ]);
    expect(measuredRows([part(61), part(undefined)])).toBeNull();
  });

  it("fits the rows to the list's height as drawn", () => {
    const rows = [{ top: 8, end: 8 + 44 }, { top: 8 + 44, end: 8 + 88 }];
    expect(fitRows(rows, menuHeight(rows))).toEqual(rows);
    expect(fitRows(rows, 16 + 176)).toEqual([{ top: 8, end: 8 + 88 }, { top: 8 + 88, end: 8 + 176 }]);
    expect(menuHeight(fitRows(rows, 300))).toBe(300);
    expect(fitRows(rows, 0)).toEqual(rows);
  });
});

describe("the ≡ list's sheet", () => {
  // Philip's list on his iPhone (402 x 874 pt, 62 pt above the safe area), 11.11.2026, 22:38: pulled up, the sheet went to its
  // second, full-height detent, where iOS draws it opaque white and edge to edge.
  const philip = ["BWL", "Jahresabschluss", "VWL", "Mathe", "Datenanalyse", "Mathematisches Propädeutikum für Wirtschaftswissenschaftler"];
  const cap = 874 - 62 - 34 - TAP;

  it("gives the sheet one height, the list's, that stays a tap's height under the status bar", () => {
    const rows = menuRows(philip.slice(0, 3), 402);
    expect(sheetHeight(rows, bodyLine(), 874, 62, 34)).toBe(menuHeight(rows) + SPACE.l);
    expect(874 - 34 - sheetHeight(rows, bodyLine(), 874, 62, 34)).toBeGreaterThanOrEqual(62 + TAP);
  });

  it("caps a longer list, which then scrolls, at most a tap's height under the status bar (measured above the home indicator)", () => {
    // 12.11.: measured from the screen's edge the sheet reached 34 pt higher and cut the page's head.
    for (const scale of [1, 23 / 17]) {
      const height = sheetHeight(menuRows([...philip, ...philip], 402, scale), bodyLine(scale), 874, 62, 34);
      expect(height).toBeLessThanOrEqual(cap);
      expect(874 - 34 - height).toBeGreaterThanOrEqual(62 + TAP);
    }
  });

  it("ends a capped sheet halfway through a line of text, the half line saying that more follows (D120)", () => {
    // An iPhone 17 Pro, an SE, a narrow window and a Pro Max, at the default, the largest normal and two accessibility sizes.
    let capped = 0;
    for (const [width, height, top, bottom] of [[402, 874, 62, 34], [375, 667, 20, 0], [400, 640, 24, 20], [440, 956, 62, 34]] as const) {
      for (const scale of [1, 23 / 17, 2.35, 3.12]) {
        const rows = menuRows(philip, width, scale);
        const sheet = sheetHeight(rows, bodyLine(scale), height, top, bottom);
        if (sheet === menuHeight(rows) + SPACE.l) continue;
        capped += 1;
        const cuts = middles(rows, bodyLine(scale)).map((at) => SPACE.l + at);
        expect(cuts).toContain(sheet);
        // The next line's half would have run past the cap: no more of the screen is left unused.
        expect(cuts.find((at) => at > sheet) ?? Infinity).toBeGreaterThan(height - top - bottom - TAP);
      }
    }
    expect(capped).toBeGreaterThan(10);
  });

  it("ends the sheet halfway through a line with the rows and a line as drawn at AX3 and AX5, not as estimated", () => {
    // 18.11., web at 2.35 and 3.12: pages 61 and 78 pt high; the estimate's 44 pt rows put the sheet's end anywhere in "B290
    // Global Strategy" and "Postfach". The modules unfolded under the Module row, names over two lines (21.11.: 114 and 148 pt).
    for (const [page, line] of [[61, 53], [78, 70]] as const) {
      const parts = [
        ...Array.from({ length: PAGE_ROWS }, () => ({ height: page, row: true })),
        { height: DIVIDER, row: false },
        { height: page, row: true },
        ...philip.map(() => ({ height: 2 * line + 2 * SPACE.xs, row: true })),
        { height: DIVIDER, row: false },
        { height: page, row: true },
      ];
      const rows = measuredRows(parts) ?? [];
      const sheet = sheetHeight(rows, line, 852, 59, 34);
      expect(sheet).toBeLessThan(menuHeight(rows) + SPACE.l);
      expect(middles(rows, line).map((at) => SPACE.l + at)).toContain(sheet);
    }
  });

  it("shows every page above the modules whole under the cap of a 375 pt phone; the rest scrolls, under half a line", () => {
    // Review 12.11.: the sheet cut "Kontakte & Orte" at its corner.
    const rows = menuRows(philip, 375);
    const sheet = sheetHeight(rows, bodyLine(), 667, 20, 0);
    expect(SPACE.l + nth(rows, PAGE_ROWS - 1).end).toBeLessThanOrEqual(sheet);
    expect(middles(rows, bodyLine()).map((at) => SPACE.l + at)).toContain(sheet);
  });

  it("cuts a Pro Max's sheet at AX5 through the second line of \"Kontakte & Orte\", leaving less than a row of one line unused", () => {
    // Review 21.11., web, 440 x 956 pt at 3.12: pages 78 pt, a line 70; "Kontakte & Orte" and "Einstellungen" over two lines.
    // Cut at the row's middle, its first line showed whole over nothing and 112 pt of the screen stayed empty.
    const rows = drawnList(78, 70, [9, 11]);
    const kontakte = nth(rows, 9);
    const sheet = sheetHeight(rows, 70, 956, 0, 0);
    expect(sheet - SPACE.l).toBe(lineMiddles(kontakte, 70)[1]);
    expect(956 - TAP - sheet).toBeLessThan(78);
    expect(956 - TAP - (SPACE.l + middle(kontakte))).toBe(112);
  });
});

describe("the foot of the ≡ list (D120)", () => {
  /** `count` rows, each `row` pt high, under the list's inset. */
  const rows = (count: number, row = TAP) => Array.from({ length: count }, (_, i) => ({ top: MENU_PADDING + i * row, end: MENU_PADDING + (i + 1) * row }));
  /** A line of text in a row of one line `row` pt high, as drawn on web: 22 at the usual sizes, 53 at AX3, 70 at AX5. */
  const lineIn = (row: number) => (row <= TAP ? 22 : row - 2 * SPACE.xs);

  it("ends under the last row, with no gap and no half row, where the list fits", () => {
    const list = rows(5);
    expect(shownHeight(list, 400, 22)).toBe(menuHeight(list));
    expect(shownHeight(list, menuHeight(list), 22)).toBe(menuHeight(list));
    expect(hidesRows(list, menuHeight(list))).toBe(false);
    // Short only of the inset under the last row: no row is hidden, so nothing to hint at.
    expect(shownHeight(list, menuHeight(list) - 3, 22)).toBe(menuHeight(list) - 3);
    expect(hidesRows(list, menuHeight(list) - 3)).toBe(false);
  });

  it("shows half the last row where the list is less than a row too tall", () => {
    const list = rows(5);
    expect(shownHeight(list, nth(list, -1).end - 10, 22)).toBe(middle(nth(list, -1)));
    expect(hidesRows(list, middle(nth(list, -1)))).toBe(true);
    // Not even its half fits: the row before shows half, never a sliver of the last one.
    expect(shownHeight(list, middle(nth(list, -1)) - 1, 22)).toBe(middle(nth(list, -2)));
  });

  it("ends halfway through a row of one line where the list is many rows too tall, every row above it whole", () => {
    for (const row of [TAP, 61, 78]) {
      const list = rows(40, row);
      for (const room of [200, 333, 517, 700]) {
        const height = shownHeight(list, room, lineIn(row));
        const cut = list.filter(({ top, end }) => top < height && height < end);
        expect(cut).toHaveLength(1);
        expect(middle(nth(cut, 0))).toBe(height);
        expect(height).toBeLessThanOrEqual(room);
        expect(list.map(middle).find((at) => at > height)).toBeGreaterThan(room);
      }
    }
  });

  it("takes the room where not even half the first line fits", () => {
    expect(shownHeight(rows(3), 20, 22)).toBe(20);
  });

  it("finds a row's lines from its height and a line as drawn: one in a row a tap high, centred in a taller one", () => {
    expect(lineMiddles({ top: 8, end: 52 }, 22)).toEqual([30]);
    // A module's name over two lines at the default size: two lines of 22 and the row's padding.
    expect(lineMiddles({ top: 0, end: 52 }, 22)).toEqual([4 + 11, 4 + 33]);
    // AX3 as drawn on web: a line 53 pt, a row of one line 61, of two 114, of three 167.
    expect(lineMiddles({ top: 0, end: 61 }, 53)).toEqual([30.5]);
    expect(lineMiddles({ top: 0, end: 114 }, 53)).toEqual([4 + 26.5, 4 + 79.5]);
    expect(lineMiddles({ top: 0, end: 167 }, 53)).toHaveLength(3);
    // A line a bit off, as an estimate stretched to the list's height is: still two.
    expect(lineMiddles({ top: 0, end: 118 }, 53)).toHaveLength(2);
  });

  it("cuts a row of two lines through one of its lines, never between them (review 21.11.: \"Kontakte &\" whole over nothing)", () => {
    // Every room from the first row's foot to the list's: wherever the cut falls in a row of two lines, it runs through one.
    for (const [page, line] of [[61, 53], [78, 70]] as const) {
      const list = drawnList(page, line, [3, 9, 11]);
      for (let room = page; room < nth(list, -1).end; room += 1) {
        const height = shownHeight(list, room, line);
        const cut = list.find(({ top, end }) => top < height && height < end);
        expect(cut && lineMiddles(cut, line)).toContain(height);
      }
    }
  });

  // Review 21.11. (R5-1), web at 0.82: a module's name over two lines of 18 pt and its padding fit in a tap's height, so the
  // row's height read one line and the panel ended between them, "Mathematik für die" whole over nothing.
  it("counts a row's lines from its label as drawn below the default text size, and cuts a name of two lines through one", () => {
    const at = (height: number, text: number) => ({ height, row: true, text });
    const parts = [
      ...Array.from({ length: PAGE_ROWS }, () => at(TAP, 18)),
      { height: DIVIDER, row: false },
      at(TAP, 18),
      ...Array.from({ length: 6 }, () => at(TAP, 36)),
      { height: DIVIDER, row: false },
      at(TAP, 18),
    ];
    const list = measuredRows(parts, 18) ?? [];
    expect([lineMiddles(nth(list, PAGE_ROWS + 1), 18), lineMiddles(nth(list, 0), 18)]).toEqual([[MENU_PADDING + 11 * TAP + DIVIDER + 13, MENU_PADDING + 11 * TAP + DIVIDER + 31], [30]]);
    for (let room = TAP; room < nth(list, -1).end; room += 1) {
      const height = shownHeight(list, room, 18);
      const cut = list.find(({ top, end }) => top < height && height < end);
      expect(cut && lineMiddles(cut, 18)).toContain(height);
    }
    // Before the labels report, a row's height still tells its lines.
    expect(measuredRows(parts, null)?.[PAGE_ROWS + 1]).toEqual({ top: MENU_PADDING + 11 * TAP + DIVIDER, end: MENU_PADDING + 12 * TAP + DIVIDER });
  });

  it("leaves less than a row of one line unused under the cut, but where a divider lies under it", () => {
    for (const [page, line] of [[TAP, 22], [61, 53], [78, 70]] as const) {
      const list = drawnList(page, line, [3, 9, 11]);
      // Where each divider starts: under a row whose next one begins a divider lower.
      const dividers = list.slice(1).map((row) => row.top - DIVIDER).filter((start, i) => start >= nth(list, i).end);
      for (let room = page; room < nth(list, -1).end; room += 1) {
        const height = shownHeight(list, room, line);
        const across = dividers.some((start) => height < start && start < room);
        expect(room - height).toBeLessThan(across ? page + DIVIDER : page);
      }
    }
  });
});

describe("a row's label", () => {
  const SOFT = "\u00AD";

  it("breaks a word wider than the row at its syllables, inside the row (AX5: \"Anmeldungen\" ran past an iPhone's edge)", () => {
    const label = rowLabel("Anmeldungen", pageRoom(393), 3.12);
    expect(label).toContain(SOFT);
    expect(label.replaceAll(SOFT, "")).toBe("Anmeldungen");
    expect(textWidth(label.split(SOFT)[0] ?? "", "semibold", 17 * 3.12)).toBeLessThanOrEqual(pageRoom(393));
  });

  it("leaves words that fit whole, so a label wraps between words at the usual sizes", () => {
    for (const label of ["Anmeldungen", "Kontakte & Orte", "Einstellungen"]) expect(rowLabel(label, pageRoom(300), 23 / 17)).toBe(label);
    expect(rowLabel("Mathematisches Propädeutikum", moduleRoom(393), 1)).toBe("Mathematisches Propädeutikum");
  });
});

describe("the iPad panel's width", () => {
  const labels = ["Heute", "Termine", "Prüfungen", "Anmeldungen", "Studium", "Lernplan", "Karteikarten", "Postfach", "Mensa", "Kontakte & Orte", "Einstellungen"];

  it("stays 300 pt at the default and the largest normal text size", () => {
    expect(menuWidth(labels)).toBe(PANEL);
    expect(menuWidth(labels, 23 / 17)).toBe(PANEL);
  });

  it("widens at the accessibility sizes so the longest word fits whole (AX5 cut \"Anmeldungen\" at 300 pt)", () => {
    const width = menuWidth(labels, 3.12);
    expect(width).toBeGreaterThan(PANEL);
    expect(width).toBeGreaterThanOrEqual(Math.ceil(textWidth("Einstellungen", "semibold", 17 * 3.12)));
    expect(width).toBeLessThan(PANEL * 3.12);
  });

  it("gives a page's label no more room than its row leaves it, so the panel is wide enough for the word as drawn", () => {
    // Web, 20.11., at 2.35 in a 343 pt panel: the row's insets, the symbol and the stack's spacing before and after the label left
    // it 255 pt, and "Anmeldungen", 256.5 pt as drawn, broke as "Anmeldunge / n".
    expect(pageRoom(343)).toBeLessThanOrEqual(255);
    for (const scale of [2.35, 3.12]) {
      expect(pageRoom(menuWidth(labels, scale))).toBeGreaterThanOrEqual(textWidth("Anmeldungen", "semibold", 17 * scale));
    }
  });
});

describe("the ≡ list's code column", () => {
  const demo = ["B180", "B290", "E210", "E230", "S100", "S220"];

  it("stays 44 pt at the default text size", () => {
    expect(codeColumn(demo)).toBe(CODE_COLUMN);
    expect(codeColumn(demo, 0.82)).toBe(CODE_COLUMN);
    expect(codeColumn([])).toBe(CODE_COLUMN);
  });

  it("holds the widest code whole at the largest normal size (17.11.: 'B18' over '0'), iOS's footnote at 19 pt", () => {
    const column = codeColumn(demo, 23 / 17);
    expect(column).toBeGreaterThan(CODE_COLUMN);
    expect(column).toBeGreaterThanOrEqual(Math.ceil(textWidth("B180", "semibold", 19)));
  });

  it("widens for a long code at any size, which broke over two lines in 44 pt", () => {
    expect(codeColumn([...demo, "MA5_01"])).toBeGreaterThanOrEqual(Math.ceil(textWidth("MA5_01", "semibold", 13)));
  });

  it("gives a name beside a wider column less room, so the list's height counts its extra lines", () => {
    const names = ["Kosten- und Leistungsrechnung"];
    expect(menuHeight(menuRows(names, 300, 23 / 17, codeColumn(demo, 23 / 17)))).toBeGreaterThanOrEqual(menuHeight(menuRows(names, 300, 23 / 17)));
  });
});
