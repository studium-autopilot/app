/**
 * The large widget's size on the device the app runs on, for the week's boxes: the app sets their lines for the widths and heights
 * the widget will have (`weekBox.ts`), since the extension can't measure text and breaks words where it likes. Sizes in points from
 * Apple's table of widget sizes per screen (Human Interface Guidelines › Widgets › Specifications), the screen in portrait; a widget
 * keeps its size when an iPad turns. A screen the table doesn't name takes the largest entry of its kind (iPhone or iPad) it
 * holds (an iPhone 17 Pro's 402 × 874 the 393 × 852 one's), so its boxes are set for a widget no wider than its own; one smaller
 * than all of them (a 300 pt wide phone screen, say) the smallest of its kind: its boxes are never set for more room than it has.
 * The small and medium widgets' sizes come from the same table (`widgetSizes`), and the lock screen's rectangular widget and inline
 * line: their titles and rows are set for them too.
 */
export interface WidgetSize {
  width: number;
  height: number;
}

/** The lock screen's rectangular widget's width and height, and the inline line's width. */
type Lock = readonly [number, number, number];

/**
 * Screen width and height, portrait; the large widget's width and height; the small widget's side, which is also the medium
 * widget's height (the medium one is as wide as the large one); the lock screen's sizes where Apple's table names them.
 */
type Row = readonly [number, number, number, number, number, Lock?];

const PHONES: readonly Row[] = [
  // Not in Apple's lock-screen columns (an iPhone in Display Zoom): the SE's scaled by the screen's width (320 of 375) and rounded
  // down, as Apple's rows grow with it: the inline line is 0.60 of the width on every phone, the rectangular widget 0.39–0.44.
  [320, 568, 292, 311, 141, [130, 58, 192]],
  [375, 667, 321, 324, 148, [153, 68, 225]],
  [360, 780, 329, 345, 155, [157, 72, 225]],
  [375, 812, 329, 345, 155, [157, 72, 225]],
  [390, 844, 338, 354, 158, [160, 72, 234]],
  [393, 852, 338, 354, 158, [160, 72, 234]],
  [414, 736, 348, 357, 159, [170, 76, 248]],
  [414, 896, 360, 379, 169, [160, 72, 248]],
  [428, 926, 364, 382, 170, [172, 76, 257]],
  [430, 932, 364, 382, 170, [172, 76, 257]],
];

/** Apple's table names no lock-screen sizes for iPads: `padLock` estimates them. */
const PADS: readonly Row[] = [
  [744, 1133, 305.5, 305.5, 141],
  [768, 1024, 305.5, 305.5, 141],
  [810, 1080, 320.5, 320.5, 146],
  [834, 1112, 327.5, 327.5, 150],
  [820, 1180, 342, 342, 155],
  [834, 1194, 342, 342, 155],
  [1024, 1366, 378.5, 378.5, 170],
];

/**
 * An iPad's lock screen, which Apple's table leaves out. The rectangular widget is as small beside the small widget as on the
 * phone where it is smallest (160 × 72 beside a 169 pt small widget, 414 × 896); small + 2 was wider than that phone's (review
 * 23.11.). The inline line is the narrowest phone's. A title set for these is never cut.
 */
const padLock = (side: number): Lock => [Math.floor((side * 160) / 169), Math.floor((side * 72) / 169), 225];

/**
 * An iPhone SE's large widget, the narrowest one the short names are made for: where no screen is known, every box is set for it.
 * A 320 pt wide screen (an iPhone in Display Zoom) has a narrower one, 292 × 311; its boxes get the shorter forms of a name
 * (the first whole words, the code) where the whole doesn't fit.
 */
export const SMALLEST_LARGE: WidgetSize = { width: 321, height: 324 };

/** Narrower screens are phones (the widest iPhone is 440 pt, the narrowest iPad 744). */
const PAD_FROM = 600;

function rowFor(screen: WidgetSize): Row {
  const short = Math.min(screen.width, screen.height);
  const long = Math.max(screen.width, screen.height);
  const rows = short < PAD_FROM ? PHONES : PADS;
  const area = ([, , width, height]: Row) => width * height;
  const held = rows.filter(([w, h]) => w <= short && h <= long);
  return held.length
    ? held.reduce((a, b) => (area(b) > area(a) ? b : a))
    : rows.reduce((a, b) => (area(b) < area(a) ? b : a));
}

export function largeWidgetSize(screen: WidgetSize): WidgetSize {
  const [, , width, height] = rowFor(screen);
  return { width, height };
}

/** `tile`: the room for the deadline's title where the deadline stands under the sessions (Windows), not beside them. */
export interface MediumSize extends WidgetSize {
  tile?: WidgetSize;
}

/**
 * The home-screen widgets the app sets texts for (`fit.ts`): the large one's boxes, the small one's and the medium one's lines.
 * The medium widget is the large one's width and the small one's height.
 */
export interface WidgetSizes {
  small: WidgetSize;
  medium: MediumSize;
  large: WidgetSize;
  /** The lock screen's rectangular widget. */
  lock: WidgetSize;
  /** The width of the inline line above the clock, in points. */
  inline: number;
  /** How many deadlines "Nächste Frist" holds; one where nothing is said, as on the phones. */
  deadlines?: number;
}

export function widgetSizes(screen: WidgetSize): WidgetSizes {
  const [, , width, height, side, lock] = rowFor(screen);
  const [lockWidth, lockHeight, inline] = lock ?? padLock(side);
  return {
    small: { width: side, height: side },
    medium: { width, height: side },
    large: { width, height },
    lock: { width: lockWidth, height: lockHeight },
    inline,
  };
}

/** Where no screen is known: an iPhone SE's, as `SMALLEST_LARGE`. */
export const SMALLEST_SIZES: WidgetSizes = {
  small: { width: 148, height: 148 },
  medium: { width: 321, height: 148 },
  large: SMALLEST_LARGE,
  lock: { width: 153, height: 68 },
  inline: 225,
};
