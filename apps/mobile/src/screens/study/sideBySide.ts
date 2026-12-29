/** The window's width per unit of text size from which the module page's two columns stand side by side. */
const SIDE_BY_SIDE_MIN = 1180;

/**
 * Whether the module page's two columns (7 : 5) have room side by side: the window's width per unit of text size. The right
 * column is 5/12 of the window; in a window under 1180 pt it broke ILIAS's file names inside ("Vorlesung_4_Kerndichten_und_Hist|
 * ogramme") and, at the text size 1.35, a session tile's topic ("Optimieru|ng") in every iPad window (fit sweep, round 2). An
 * 11" iPad in landscape (1194 pt) at the standard text size has the room; a split window, or a larger text size, shows one
 * column, as portrait does. A text size under the standard one doesn't count as room.
 */
export function roomSideBySide(width: number, fontScale: number): boolean {
  return width / Math.max(fontScale, 1) >= SIDE_BY_SIDE_MIN;
}
