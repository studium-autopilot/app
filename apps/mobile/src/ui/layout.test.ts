import { describe, expect, it } from "vitest";
import { BAND_FADE, headTop, heldHeight, layoutFor, navBar, pageEnd, partHold, releasedHeight, sheetCoverEnd } from "./layout";
import { displayLineHeight } from "./theme";

describe("layoutFor", () => {
  it("gives an iPhone Obsidian's density: 8 pt page margin, 12 pt inside, the capsule 16 pt in", () => {
    expect(layoutFor(402, 1)).toMatchObject({ regular: false, margin: 8, pad: 12, edge: 16 });
  });

  it("spaces an iPhone's sections 16 pt and its cards 8 pt apart, an iPad's 24 and 12", () => {
    expect(layoutFor(402, 1)).toMatchObject({ gap: 16, stack: 8 });
    expect(layoutFor(1376, 1)).toMatchObject({ gap: 24, stack: 12 });
  });

  it("keeps an iPad's margins", () => {
    expect(layoutFor(1376, 1)).toMatchObject({ regular: true, wide: true, margin: 20, pad: 16, edge: 20 });
    expect(layoutFor(1032, 1)).toMatchObject({ regular: true, margin: 20, pad: 16 });
  });

  it("counts a 13-inch iPad in portrait as wide (Heute's five tiles in a row and the strip), an 11-inch one not", () => {
    expect(layoutFor(1032, 1).wide).toBe(true);
    expect(layoutFor(834, 1).wide).toBe(false);
  });

  it("starts an iPhone's page in landscape at the safe area's side, clear of the Dynamic Island (simulator, 23.11.: 20 pt in a 62 pt safe area)", () => {
    // iPhone 18 Pro turned: 874 pt wide, the safe area 62 pt in at either side.
    expect(layoutFor(874, 1, 62)).toMatchObject({ regular: true, side: 62, margin: 62, edge: 20 });
    // An iPhone with a notch (47 pt) and a phone-width window in landscape keep at least their own margins.
    expect(layoutFor(844, 1, 47).margin).toBe(47);
    expect(layoutFor(600, 1, 4).margin).toBe(8);
  });

  it("keeps every margin where the safe area has no sides (portrait, iPad)", () => {
    expect(layoutFor(402, 1, 0)).toMatchObject({ side: 0, margin: 8 });
    expect(layoutFor(1376, 1, 0)).toMatchObject({ side: 0, margin: 20 });
    expect(layoutFor(820, 1)).toMatchObject({ side: 0, margin: 20 });
  });

  it("marks the accessibility text sizes", () => {
    expect(layoutFor(402, 1.35).largeText).toBe(false);
    expect(layoutFor(402, 1.65).largeText).toBe(true);
  });
});

describe("headTop", () => {
  it("starts a phone's head 6 pt into the band under the Dynamic Island (Philip, 11.11.: empty space in the head)", () => {
    expect(headTop(62, false)).toBe(56);
    expect(headTop(59, false)).toBe(54);
  });

  it("starts at the safe area on phones without the island", () => {
    expect(headTop(47, false)).toBe(47);
    expect(headTop(20, false)).toBe(20);
  });

  it("keeps an iPad's head 8 pt under the status bar", () => {
    expect(headTop(24, true)).toBe(32);
  });
});

describe("sheetCoverEnd", () => {
  it("covers a phone's head while a sheet is up: solid at the sheet's edge, past Heute's greeting (it showed sliced, 11.11.)", () => {
    for (const insetTop of [62, 59, 47, 20]) {
      const end = sheetCoverEnd(insetTop, false);
      expect(end - BAND_FADE).toBeGreaterThanOrEqual(insetTop);
      expect(end).toBeGreaterThanOrEqual(headTop(insetTop, false) + displayLineHeight(28));
    }
  });

  it("leaves an iPad's head as it is: its sheets stand under the whole head", () => {
    expect(sheetCoverEnd(24, true)).toBe(0);
  });
});

describe("heldHeight", () => {
  it("keeps the tallest height a tab's list has had, so a shorter list never shortens the page (Philip, 11.11.: the page jumped)", () => {
    let held = 0;
    for (const measured of [330.4, 480, 120, 330]) held = heldHeight(held, measured);
    expect(held).toBe(480);
  });

  it("settles on the height it holds: the held block measures that height again and nothing changes", () => {
    const held = heldHeight(0, 300.33);
    expect(heldHeight(held, held)).toBe(held);
  });
});

describe("the page's end and ≡", () => {
  it("ends a page with its last row 16 pt above ≡, not a safe area lower (Heute left 122 pt empty, 12.11.)", () => {
    // iPhone with a home indicator: ≡ 22 pt above the edge, its top at 72, the last row ends at 88; the scroll view adds the
    // 34 pt safe area.
    expect(navBar(34, 16)).toEqual({ bottom: 22, top: 72, clear: 88 });
    expect(pageEnd(34, 16) + 34).toBe(88);
    // iPad (20 pt safe area), and an iPhone without a home indicator.
    expect(pageEnd(20, 20) + 20).toBe(navBar(20, 20).clear);
    expect(pageEnd(0, 16)).toBe(82);
  });

  it("lets a held block shrink once its extra lies wholly below the screen", () => {
    expect(releasedHeight(600, 400, 150)).toBe(600);
    expect(releasedHeight(600, 400, 200)).toBe(400);
    expect(releasedHeight(400, 400, 0)).toBe(400);
  });

  it("holds a page's parts at their height only across a switch, and never beyond their content otherwise", () => {
    // The tree, 2400 pt with its folders open; closing them, it is 900 pt: no hold, the page ends with it.
    let hold = partHold({ held: 0, natural: 0 }, { kind: "layout", height: 2400 });
    hold = partHold(hold, { kind: "layout", height: 900 });
    expect(hold).toEqual({ held: 0, natural: 900 });
    // Switched to Überblick (300 pt): the 900 stay while the student is down there, so the switch doesn't move.
    hold = partHold(partHold(hold, { kind: "switch" }), { kind: "layout", height: 300 });
    expect(hold.held).toBe(900);
    // Scrolling, the 600 added go once they lie wholly below the screen, and the page ends with Überblick.
    expect(partHold(hold, { kind: "scroll", below: 599 }).held).toBe(900);
    expect(partHold(hold, { kind: "scroll", below: 600 })).toEqual({ held: 0, natural: 300 });
    // Back on the tree, it is as tall by itself: nothing held, and it may shrink again.
    expect(partHold(partHold(hold, { kind: "switch" }), { kind: "layout", height: 900 }).held).toBe(0);
  });
});
