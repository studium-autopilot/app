/**
 * Corner radii: the app's radii by role, the system containers it nests in, and the one rule for a
 * rounded shape inside another. The only file with radius numbers; the lint (`studium/radius-token`) rejects them elsewhere.
 */

/** The app's radii, by what is rounded. */
export const RADIUS = {
  /** The smallest marks: a kind's square dot in a chip. */
  hair: 1,
  /** Legend swatches and the small marks of charts. */
  mark: 2,
  /** The semester strip's weeks, bars and swatches of timelines. */
  cell: 3,
  /** Event chips, the days of a strip, today's column in the week. */
  chip: 4,
  /** A session in the week and a module in the semester columns. */
  box: 5,
  /** A day in the month and the week's day heads. */
  day: 6,
  /** Buttons, inputs, date blocks, chips you tap. */
  control: 8,
  /** Cards and lists. */
  card: 10,
  /** The flashcard of a learning session. */
  flashcard: 14,
  /** A key of the first start's road, and the controls made of the same stuff. */
  key: 15,
  /** The app icon at 96 pt, as the home screen rounds it. */
  appIcon: 22,
  /** Android's action sheet (its top corners) and text prompt, the app's own, as Material 3 rounds a bottom sheet and a dialog. */
  overlay: 28,
  /** The ≡ list's panel on an iPad, as iPadOS 26 rounds a popover (`SYSTEM_RADIUS.popover`). */
  menu: 30,
  /** Fully round: pills, dots, lines, circles (React Native rounds no more than half the shorter side). */
  pill: 999,
} as const;

/** The size the home screen rounds its icon at `RADIUS.appIcon`. */
const APP_ICON_SIZE = 96;

/** An app icon `size` pt across, rounded at the home screen's share (the welcome's smaller icon). */
export function appIconRadius(size: number): number {
  return (size * RADIUS.appIcon) / APP_ICON_SIZE;
}

/**
 * The corners of the system's containers the app puts rounded shapes into (iOS/iPadOS 26). Popover: measured on the ≡ menu in
 * Philip's TestFlight screenshot of 18.11. (iPad Pro, iPadOS 26.5). Sheet: an iPhone's sheet follows the display's corner, at
 * least this much on the phones iOS 26 runs on with round corners. Widget: a home-screen widget.
 */
export const SYSTEM_RADIUS = { popover: 30, sheet: 38, widget: 22 } as const;

/**
 * Concentric corners, as Apple's own UI draws them: a shape `inset` from the edges of a container rounded at `outer` is rounded
 * at `outer - inset`, so the gap between the two curves is as wide at the corner as along the sides. Deep inside a container the
 * curves no longer face each other; there the shape keeps its own radius, `min`.
 */
export function concentric(outer: number, inset: number, min: number = RADIUS.mark): number {
  return Math.max(outer - inset, min);
}

/** The same rule from the inside out: a frame `gap` outside a shape rounded at `inner` is rounded at `inner + gap`. */
export function enclosing(inner: number, gap: number): number {
  return inner + gap;
}
