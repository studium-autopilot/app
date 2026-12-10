import { describe, expect, it } from "vitest";
import { NAV_FOOTPRINT, navBar } from "../../ui/layout";
import { bodyLine, hidesRows, lineMiddles, menuHeight, menuRows } from "./menuHeight";
import { menuPlacement, type Insets, type MenuFrame } from "./menuPlacement";

/** Between ≡ and the list above it, and between the list and the safe area's edges. */
const MENU_GAP = 8;

/** ≡ as `useNavBar` places it on an iPad: 20 pt from the right edge, its lower edge where `navBar` puts it. */
const button = (insets: Insets) => ({ right: insets.right + 20, bottom: navBar(insets.bottom, 20).bottom, size: NAV_FOOTPRINT });

/** A list of rows each `row` pt high, `count` of them, under the list's inset of 8 pt: as tall as `menuHeight` says. */
const list = (count: number, row = 44) => ({ width: 300, line: bodyLine(), rows: Array.from({ length: count }, (_, i) => ({ top: 8 + i * row, end: 8 + (i + 1) * row })) });

/** The list's edges, measured from the window's top left. */
function edges(frame: MenuFrame, window: { width: number; height: number }) {
  return { top: window.height - frame.bottom - frame.height, bottom: window.height - frame.bottom, left: window.width - frame.right - frame.width, right: window.width - frame.right };
}

describe("the iPad's ≡ list", () => {
  // Philip's 13" iPad Pro in landscape, 18.11.: 1376 × 1032 pt, the status bar 24 pt, the home indicator 20 pt.
  const ipad = { width: 1376, height: 1032 };
  const safe = { top: 24, right: 0, bottom: 20, left: 0 };

  it("stands right above ≡, its right edge on the button's, the whole list when it fits", () => {
    const frame = menuPlacement(list(15), ipad, safe, button(safe));
    expect(frame).toEqual({ right: 20, bottom: 20 + NAV_FOOTPRINT + MENU_GAP, width: 300, height: menuHeight(list(15).rows) });
    expect(edges(frame, ipad).bottom).toBe(ipad.height - 20 - NAV_FOOTPRINT - MENU_GAP);
  });

  it("gets the room between the status bar and ≡ when the list is taller, and scrolls inside instead of being cut", () => {
    // 18.11., Heute scrolled: UIKit's popover ended far above ≡ and cut Heute, Termine, Prüfungen at the top and Mensa, Kontakte &
    // Orte and Einstellungen at the bottom.
    const frame = menuPlacement(list(32), ipad, safe, button(safe));
    expect(edges(frame, ipad).top).toBeGreaterThanOrEqual(safe.top + MENU_GAP);
    expect(frame.height).toBeLessThan(menuHeight(list(32).rows));
    expect(hidesRows(list(32).rows, frame.height)).toBe(true);
  });

  it("ends a panel that scrolls halfway through a line of text, the half line saying that more follows (D120)", () => {
    // An iPad Air 11" in landscape and in portrait, folded and unfolded, at the default, the largest normal and two
    // accessibility sizes. Review, 20.11.: in landscape, the modules listed, the panel ended flush on Mensa and hid Einstellungen.
    const modules = ["Jahresabschluss", "Global Strategy", "Mikro II", "Makro II", "Mathe", "Quant. Methoden"];
    let scrolled = 0;
    for (const air of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }]) {
      for (const scale of [1, 23 / 17, 2.35, 3.12]) {
        for (const open of [false, true]) {
          const rows = menuRows(modules, 300, scale, 44, open);
          const frame = menuPlacement({ width: 300, rows, line: bodyLine(scale) }, air, safe, button(safe));
          const room = air.height - safe.top - MENU_GAP - frame.bottom;
          if (!hidesRows(rows, frame.height)) {
            expect(frame.height).toBe(menuHeight(rows));
            continue;
          }
          scrolled += 1;
          const cuts = rows.flatMap((row) => lineMiddles(row, bodyLine(scale)));
          expect(cuts).toContain(frame.height);
          // The next line's half would have run past the room: no more of it is left unused.
          expect(cuts.find((at) => at > frame.height)).toBeGreaterThan(room);
        }
      }
    }
    expect(scrolled).toBeGreaterThan(4);
  });

  it("stays inside the safe area and above ≡ in every window, a narrow Stage Manager one too", () => {
    const windows = [
      { width: 1376, height: 1032 },
      { width: 1032, height: 1376 },
      { width: 1194, height: 834 },
      { width: 700, height: 420 },
      { width: 700, height: 160 },
      { width: 260, height: 600 },
    ];
    const insets = [safe, { top: 0, right: 0, bottom: 0, left: 0 }, { top: 32, right: 12, bottom: 34, left: 12 }];
    for (const window of windows) {
      for (const inset of insets) {
        for (const count of [2, 15, 45]) {
          const at = button(inset);
          const frame = menuPlacement(list(count), window, inset, at);
          const box = edges(frame, window);
          expect(box.top).toBeGreaterThanOrEqual(inset.top);
          expect(box.left).toBeGreaterThanOrEqual(inset.left);
          expect(box.right).toBeLessThanOrEqual(window.width - inset.right);
          expect(box.bottom).toBeLessThanOrEqual(window.height - at.bottom - at.size);
          expect(frame.height).toBeLessThanOrEqual(menuHeight(list(count).rows));
          expect(frame.height).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});
