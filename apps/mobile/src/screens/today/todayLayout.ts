import { REST_GAP, SPACE } from "../../ui/tokens";

/** iPad landscape (a page 1104 pt wide beside the narrow sidebar on an 11" iPad, up to 1376): the week and the lists side by side.
 * Portrait (1032 pt) stacks them: side by side, the week's columns would shrink to about 127 pt and the lists to 290 pt. */
export const SIDE_BY_SIDE_WIDTH = 1100;

/** Whether Heute puts the lists next to the week, as Obsidian's dashboard does on the iPad (Philip, 11.11. 19:25). */
export function sideBySide(width: number): boolean {
  return width >= SIDE_BY_SIDE_WIDTH;
}

/** The week's share of the row beside the lists in iPad landscape; the lists take 1. */
export const WEEK_FLEX = 2.4;

/**
 * Where the week and the lists beside it end in iPad landscape, as points short of the screen's rest (`screenRest`, which ends
 * `REST_GAP` over the safe area; negative reaches past it): at the page's side margin above the screen's bottom edge, or the safe
 * area's if that is deeper, so the page's outer border is one width all around (Philip, 14.12.: "Border should be same all
 * around"). The page's own room under its last block (`pageEnd`) is then this much less (`Screen.endInside`).
 */
export function weekEnd({ margin, safeBottom }: { margin: number; safeBottom: number }): number {
  return Math.max(margin, safeBottom) - (safeBottom + REST_GAP);
}

/**
 * The foot of the lists' column in iPad landscape, in points short of the column's end, which is the week's. Änderungen and
 * Neue Unterlagen are notices for the whole app, not entries of a tab: they stand in a strip at the column's foot (`strip`: its
 * height, 0 without), as wide as the card above. The tabbed card has one height for all three tabs, whatever they list: it ends
 * `SPACE.m` over the strip, as the page's cards stand apart. Sized by its rows, with the notices in it, the card ended 725 pt
 * down on Termine and 928 on Fristen, and the notices moved 200 pt with the tab (review 17.11.).
 */
export function listsFoot(strip: number): { cardEnd: number; stripEnd: number } {
  return { cardEnd: strip > 0 ? strip + SPACE.m : 0, stripEnd: 0 };
}

/**
 * The week grid's width as Heute lays it out (the card's inner width), for its first frame: until it was measured the grid drew
 * its days and hours without a session (review o2). The measure follows and moves it by a point at most.
 * The exam season's day strip takes the week's place at the same width, so its pins stand in the first frame too.
 */
export function weekGridWidth(input: {
  width: number;
  margin: number;
  pad: number;
  gap: number;
  landscape: boolean;
}): number {
  const row = input.width - 2 * input.margin;
  const card = input.landscape ? ((row - input.gap) * WEEK_FLEX) / (WEEK_FLEX + 1) : row;
  // The card's padding and its hairline frame.
  return Math.max(0, Math.floor(card - 2 * input.pad - 1));
}

const WIDE_TILE_WEIGHTS = [1.6, 1, 1, 1, 1] as const;
/** Beside the sidebar on an iPad held upright, and with larger text: "Mo 07.12." and "2 Std. 35 Min." keep their one line. */
const NARROW_TILE_WEIGHTS = [1.2, 1, 1, 1, 1] as const;
const NARROW_ROW = 1000;
/** The same row for a programme the app doesn't have yet: the deadline and the cards (`TodayTiles`). */
const OTHER_TILE_WEIGHTS = [1.6, 1] as const;

/** The shares of the tiles standing in one row on a page `width` wide, whose words grow with the text size. */
export function tileWeights(other: boolean, width: number, fontScale: number): readonly number[] {
  if (other) return OTHER_TILE_WEIGHTS;
  return width < NARROW_ROW * fontScale ? NARROW_TILE_WEIGHTS : WIDE_TILE_WEIGHTS;
}
