import { REST_GAP, SPACE } from "../../ui/tokens";

/** iPad landscape (1180–1376 pt): the week and the lists side by side. Portrait (1032 pt) stacks them: side by side, the week's
 * columns would shrink to about 127 pt and the lists to 290 pt. */
export const SIDE_BY_SIDE_WIDTH = 1150;

/** Whether Heute puts the lists next to the week, as Obsidian's dashboard does on the iPad (Philip, 11.11. 19:25). */
export function sideBySide(width: number): boolean {
  return width >= SIDE_BY_SIDE_WIDTH;
}

/**
 * How much shorter than the screen's rest the week and the panel beside it are, so both end above ≡ instead of under it (the
 * panel's last rows sat under ≡ at rest, 18:09): the one screen Heute fills shows all its text, with ≡ over empty page. `clear`
 * is where a last row ends above the screen's bottom (`useNavBar`), `safeBottom` the safe area's inset; the rest ends
 * `REST_GAP` above it.
 */
function navClearance(clear: number, safeBottom: number): number {
  return Math.max(0, clear - (safeBottom + REST_GAP));
}

/** The week's share of the row beside the lists in iPad landscape; the lists take 1. */
export const WEEK_FLEX = 2.4;

/**
 * Where the week and the lists' card beside it end in iPad landscape, as points short of the screen's rest (`screenRest`, which
 * ends `REST_GAP` over the safe area; negative reaches past it): the week (`week`), and the lists' card at the latest (`inset`),
 * above ≡ (`navClearance`: 16 pt over its top). ≡ floats at the bottom right, right of the week: the week runs down to the
 * page's side margin above the screen's bottom edge, or the safe area's if that is deeper, so the page's outer border is one
 * width all around (Philip, 14.12.: "Border should be same all around"; at the rest it ended 36 pt above a 13" iPad's edge
 * beside 20 pt at the sides). It ended above ≡ too once, 86 pt of empty page under it (review 17.11.). The lists' card ends
 * above ≡, never under it (≡ hung over its corner, review 17.11.; level with the week, ≡ would lie over the notices' chevron).
 * Where ≡ would reach over the week (`menuLeft`, its left edge, short of the week's right edge), the week ends above ≡ as well.
 * `page`: how much of the page's room for ≡ under its last block (`pageEnd`) the page then doesn't need (`Screen.endInside`):
 * the week ends where the page does, so with the room under it the page scrolled by it (review 17.11.).
 */
export function landscapeEnds(input: {
  width: number;
  margin: number;
  gap: number;
  menuLeft: number;
  clear: number;
  safeBottom: number;
}): {
  week: number;
  inset: number;
  page: number;
} {
  const weekRight = input.margin + ((input.width - 2 * input.margin - input.gap) * WEEK_FLEX) / (WEEK_FLEX + 1);
  const inset = navClearance(input.clear, input.safeBottom);
  const bottom = Math.max(input.margin, input.safeBottom);
  const week = input.menuLeft >= weekRight ? bottom - (input.safeBottom + REST_GAP) : inset;
  return { week, inset, page: inset - week };
}

/**
 * The foot of the lists' column in iPad landscape, in points short of the column's end, which is the week's. Änderungen and
 * Neue Unterlagen are notices for the whole app, not entries of a tab: they stand in a strip at the column's foot (`strip`: its
 * height, both rows whatever they count, `noticeRows`), as wide as the card above, ending `stripEnd` short, 16 pt above ≡
 * (`clear`: how far above the column's end that is, `landscapeEnds`' `inset` less what the week's end already keeps). Left of
 * ≡ in its row, the strip was 66 pt narrower than the card above it, their right edges apart (Philip, 18.11.). The tabbed card
 * has one height for all three tabs, whatever they list: it ends `cardEnd` short, `SPACE.m` over the strip as the page's cards
 * stand apart, or 16 pt above ≡ without notices. Sized by its rows, with the notices in it, the card ended 725 pt down on
 * Termine and 928 on Fristen, and the notices moved 200 pt with the tab (review 17.11.).
 */
export function listsFoot(input: { strip: number; clear: number }): { cardEnd: number; stripEnd: number } {
  return { cardEnd: input.strip > 0 ? input.clear + input.strip + SPACE.m : input.clear, stripEnd: input.clear };
}

/**
 * The week grid's width as Heute lays it out (the card's inner width), for its first frame: until it was measured the grid drew
 * its days and hours without a session (the iPad shot under ≡, review o2). The measure follows and moves it by a point at most.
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

/** The small pictures' height at least (ECTS, Gesamtnote): an iPhone's, an upright iPad's, and in landscape, where the row beside the river gives
 * them more; and the desk's (Lernen) where it has a row of its own. */
export const PICTURE_HEIGHT = { phone: 156, upright: 176, column: 150, desk: 116 } as const;

/** A small picture's width in its first frame: half an iPhone, a third of an upright iPad, half the lists' column in landscape. */
export function pictureWidth(input: { width: number; margin: number; regular: boolean; landscape: boolean }): number {
  const row = input.width - 2 * input.margin;
  if (!input.regular) return Math.floor((row - SPACE.s) / 2);
  if (!input.landscape) return Math.floor((row - 2 * SPACE.m) / 3);
  return Math.floor(((row - SPACE.m) / (WEEK_FLEX + 1) - SPACE.m) / 2);
}

/** The width of the river's card, as the week under it: the page's, or in landscape the column beside the lists. */
export function leadWidth(input: { width: number; margin: number; gap: number; landscape: boolean }): number {
  const row = input.width - 2 * input.margin;
  return Math.floor(input.landscape ? ((row - input.gap) * WEEK_FLEX) / (WEEK_FLEX + 1) : row);
}
