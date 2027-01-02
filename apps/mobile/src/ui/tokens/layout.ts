import { SPACE } from "./theme";

export interface Layout {
  /** The page's: its pane's where another stands beside it (`paneLayout`), else the window's. */
  width: number;
  /** Two columns side by side (iPad landscape, large iPads). */
  wide: boolean;
  /** The window is an iPad's in portrait or larger: more tiles per row. */
  regular: boolean;
  /**
   * Page margin: 8 on iPhone (Obsidian's, Philip 11.11.: "Rand links und rechts zu breit"), 20 on iPad, and never less than the
   * safe area's side (`side`). Floating controls keep `edge` instead.
   */
  margin: number;
  /**
   * The safe area's inset at the left and right edge, the larger of the two: 0 in portrait and on an iPad, about 62 on an iPhone
   * in landscape, where the Dynamic Island lies in it. A page's `margin` is at least as wide; a bar that runs edge to edge (a
   * sheet's) keeps its content this far in.
   */
  side: number;
  /** Inside a card, a row or a tile: 12 on iPhone (Obsidian's), 16 on iPad. */
  pad: number;
  /** Between a page's sections: 16 on iPhone, 24 on iPad. */
  gap: number;
  /** Between cards and groups of one topic: 8 on iPhone (Heute's tiles), 12 on iPad. */
  stack: number;
  /** Distance of the floating ≡ capsule from the screen's edge: 16 on iPhone, 20 on iPad. */
  edge: number;
  /** An accessibility text size (AX1 and up): titles wrap without a limit, compact rows put the state under the title, tiles
   * take twice the width. */
  largeText: boolean;
}

/** From this width on (iPad portrait and up) more tiles fit per row and the serif sizes are the full ones. */
export const REGULAR_WIDTH = 700;

/** From this page width on two columns stand side by side. */
const WIDE_WIDTH = 1000;

/** Between a page that fills the screen and the bottom of the safe area. */
export const REST_GAP = SPACE.l;

/**
 * The layout of a window `width` points wide at Dynamic Type's `fontScale`, with a safe area `side` points deep at the left and
 * right edges (`Layout.side`). An iPhone in landscape kept the bare 20 pt and put "Mi 25.11.", "ECTS" and "51" under the Dynamic
 * Island (simulator, 23.11.); the margin reaches the safe area's edge, which already keeps ~15 pt of air past the island
 * (it ends ~47 pt in on an iPhone 18 Pro). The margin on top of the safe area (82 pt) cost Heute's tiles a line ("Abgabe
 * Übungsblatt" over "4") and kept nothing more in sight.
 */
export function layoutFor(width: number, fontScale: number, side = 0): Layout {
  const regular = width >= REGULAR_WIDTH;
  // Body text is 17 pt at the default size, 23 at the largest normal one (1.35) and 28 at AX1 (1.65).
  return {
    width,
    wide: width >= WIDE_WIDTH,
    regular,
    margin: Math.max(regular ? 20 : 8, side),
    side,
    pad: regular ? SPACE.l : SPACE.m,
    gap: regular ? SPACE.xl : SPACE.l,
    stack: regular ? SPACE.m : SPACE.s,
    edge: regular ? 20 : SPACE.l,
    largeText: fontScale >= 1.6,
  };
}

/**
 * The layout of a page in a pane `width` points wide beside another: the window's sizes and type, so the two heads stand on one
 * line, with the pane's own width and, where it is narrow, margins that leave the room to the text.
 */
export function paneLayout(window: Layout, width: number): Layout {
  const narrow = width < REGULAR_WIDTH;
  return {
    ...window,
    width,
    wide: width >= WIDE_WIDTH,
    margin: narrow ? SPACE.m : window.margin,
    pad: narrow ? SPACE.m : window.pad,
  };
}

/** The status bar's band ends in this fade, right where a page's head begins. */
export const BAND_FADE = 10;

/**
 * Where a page's head begins, in points from the screen's top edge, for a safe area `insetTop` points high. A phone with the
 * Dynamic Island keeps a band of about 14 pt under the island inside its safe area; the head moves up into half of it (Philip,
 * 11.11.: "Header still has empty wasted space"). Other phones start at the safe area, and never closer than `SPACE.s` to the
 * window's top: with no inset (the web export, a narrow Windows window) the serif title's ascenders were cut at the edge.
 */
export function headTop(insetTop: number, regular: boolean): number {
  if (regular) return insetTop + SPACE.s;
  return Math.max(SPACE.s, insetTop - Math.min(6, Math.max(0, insetTop - 54)));
}

/**
 * How far below its scroll view's top edge a page brings a row it scrolls to: clear of the status bar's band, which ends where a
 * page's head begins. Under a `pinned` head the scroll view begins below the band already.
 */
export function rowTop(insetTop: number, regular: boolean, pinned = false): number {
  return pinned ? SPACE.l : headTop(insetTop, regular) + SPACE.s;
}

/**
 * How far the status bar's band reaches while a sheet is up (`StatusBand`); 0 where it stays as it is. A phone's full-height
 * sheet has its edge at the safe area's top, and a page's head begins above it: the head showed sliced in half over the sheet
 * (11.11.), so the band then covers the head's line too (Heute's greeting is the tallest, 36 pt). An iPad's sheets stand in the
 * middle of the screen, under the whole head.
 */
export function sheetCoverEnd(insetTop: number, regular: boolean): number {
  return regular ? 0 : headTop(insetTop, regular) + 40;
}

/** The ≡ button inside its 2 pt rim of glass. */
export const NAV_BUTTON = 46;
/** ≡ as wide as it stands on the screen, the rim on either side included (its shadow's disc, `ButtonShadow`). */
export const NAV_FOOTPRINT = NAV_BUTTON + 4;

/**
 * Where the ≡ button sits, above the screen's bottom edge: `bottom` its lower edge, `top` its top (with 4 pt of air), `clear`
 * where a page's last row ends so that ≡ covers none of it, 16 pt above the button. `edge`: the layout's distance of floating
 * controls from the edge.
 */
export function navBar(insetBottom: number, edge: number): { bottom: number; top: number; clear: number } {
  const bottom = Math.max(insetBottom - SPACE.m, edge);
  const top = bottom + NAV_BUTTON + 4;
  return { bottom, top, clear: top + SPACE.l };
}

/**
 * The space under a page's last block: scrolled to the end, its last row stands whole above ≡ (`navBar`'s `clear`), and
 * nothing more. ≡ floats over the content (Philip, 13.11.: "The hamburger menu can just hover above content"), so this is the
 * only room a page keeps for it. The safe area comes on top (UIKit's adjustment, or `Screen`'s own padding on a keyboard page);
 * Heute added more on top of that and ended 122 pt above an iPhone's edge (Philip's photo 12.11. 09:04, a zigzag across the
 * empty end), every other page 98 pt. `inside`: what of that room the page's last blocks keep themselves (`Screen.endInside`);
 * all of it, and the page ends at its last block (Heute's week in iPad landscape, which ends at the bottom margin itself).
 */
export function pageEnd(insetBottom: number, edge: number, inside = 0): number {
  return Math.max(0, Math.max(SPACE.l, navBar(insetBottom, edge).clear - insetBottom) - inside);
}

/**
 * The height from a view `y` points into a page down to the page's bottom margin, at rest: the screen's `height` less what lies
 * above the page (`top`: the status bar, or a native header) and the safe area and `REST_GAP` under it (`useScreenRest`).
 */
export function screenRest(input: { height: number; top: number; y: number; safeBottom: number }): number {
  return Math.floor(input.height - input.top - input.y - input.safeBottom - REST_GAP);
}

/**
 * The height a block keeps when its content gets shorter: the tallest it has been. A tab that shows a shorter list would
 * shorten the page, and the scroll view would clamp its offset and move the tabs on the screen (Philip, 11.11.: "because some
 * lists were shorter it started scrolling"); held, the page keeps its length and what is left stays empty in the page colour.
 */
export function heldHeight(held: number, measured: number): number {
  return Math.max(held, Math.ceil(measured));
}

/**
 * A held block lets go of what it holds beyond its content once that lies wholly below the screen (`below`: how far the page's
 * end lies under the screen's bottom edge): the page then shortens out of sight, and no empty band stays at its end.
 */
export function releasedHeight(held: number, natural: number, below: number): number {
  return held > natural && below >= held - natural ? Math.ceil(natural) : held;
}

/** What a page's parts hold (`partHold`): `held`, the least height, 0 for none; `natural`, the shown part's own height. */
export interface PartHold {
  held: number;
  natural: number;
}

export type PartEvent = { kind: "switch" } | { kind: "layout"; height: number } | { kind: "scroll"; below: number };

/**
 * The height a page's parts keep across a switch between them (the module page's Überblick · Unterlagen): at the switch, the
 * height the part had, so a shorter part can't shorten the page and move the switch on the screen (Segmented
 * control); otherwise none, so a folder closed, a search typed or a part that stays shorter never leaves an empty band. The hold
 * goes once the part is as tall by itself, or once what it adds lies wholly below the screen (`releasedHeight`).
 */
export function partHold(hold: PartHold, event: PartEvent): PartHold {
  switch (event.kind) {
    case "switch":
      return { ...hold, held: Math.max(hold.held, Math.ceil(hold.natural)) };
    case "layout":
      return { natural: event.height, held: hold.held > event.height ? hold.held : 0 };
    case "scroll": {
      const held = releasedHeight(hold.held, hold.natural, event.below);
      return held === hold.held ? hold : { ...hold, held: 0 };
    }
  }
}
