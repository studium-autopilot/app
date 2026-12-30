import { CAMPUS_PAGES, SETTINGS_PAGE, STUDY_PAGES } from "../../runtime/pages";
import { syllables, textWidth, unbreakable } from "../../ui/text";
import { SPACE, TAP } from "../../ui/tokens";
import { nameLines } from "./nameLines";

/** The ≡ list's inset around its rows. */
export const MENU_PADDING = SPACE.s;
/** A divider between the list's groups, with room above and below. */
const DIVIDER = 2 * SPACE.s + 1;
/** A module row beside its name and code column: the list's and the row's insets, the colour square and the gaps between. */
const NAME_INSET = 2 * MENU_PADDING + 2 * SPACE.m + 12 + 3 * SPACE.m;
/** The code column at the default text size. */
const CODE_COLUMN = 44;
/**
 * iOS's footnote, the codes' size: 13 pt at the default text size, growing a little faster than body text (19 pt at the largest
 * normal size, where body is 23); a point to spare for the estimate.
 */
const FOOTNOTE = 13;
const FOOTNOTE_GROWTH = 1.1;
const CODE_SPARE = 2;
/** Body text's line height at the default size (17 pt). */
const LINE = 22;

/** A line of the rows' labels at the text size, as the estimate takes it before the list is drawn (`useMeasuredRows` then). */
export function bodyLine(scale = 1): number {
  return LINE * scale;
}

/**
 * The width of the modules' code column, the same in every row so the names line up: 44 pt at the default text size, wider where
 * the widest code needs it, at the text size too. A fixed 44 pt broke "B180" into "B18" over "0" at the largest normal size
 * (Mac, 17.11.); the code is also set at its own width (`fixedSize`), so an estimate a little short pushes its name over instead.
 */
export function codeColumn(codes: readonly string[], scale = 1): number {
  const size = FOOTNOTE * Math.max(1, scale) * FOOTNOTE_GROWTH;
  return Math.max(CODE_COLUMN, ...codes.map((code) => Math.ceil(textWidth(code, "semibold", size)) + CODE_SPARE));
}

/** The iPad panel's width at the default text size. */
const MENU_WIDTH = 300;
/**
 * A page row beside its label: the list's and the row's insets, the symbol, the row's spacing after it and again before the
 * spacer that ends the row; two points to spare. Without that second gap the room was 12 pt short of what the estimate assumed,
 * and at 2.35 the panel, as wide as "Anmeldungen" by the estimate, broke it as "Anmeldunge / n" (web, 20.11.).
 */
const PAGE_INSET = 2 * MENU_PADDING + 2 * SPACE.m + 24 + 2 * SPACE.m + 2;
/** Body text, the rows' labels: 17 pt at the default size, measured semibold, as the open page's row is set. */
const BODY = 17;

/**
 * The iPad panel's width: 300 pt, or as wide as the longest word of a page's label needs at the text size, so no word runs past
 * its edge ("Prüfungen" and "Anmeldungen" did at the largest sizes); the window may still narrow it (`menuPlacement`).
 */
export function menuWidth(labels: readonly string[], scale = 1): number {
  const words = labels.flatMap((label) => label.split(/\s+/));
  return Math.max(
    MENU_WIDTH,
    ...words.map((word) => Math.ceil(textWidth(word, "semibold", BODY * scale)) + PAGE_INSET),
  );
}

/** The room a page's label has in a row of a list `listWidth` pt wide, beside its symbol. */
export function pageRoom(listWidth: number): number {
  return listWidth - PAGE_INSET;
}

/** The room a module's name has, beside its colour and its code column (`codes` pt). */
export function moduleRoom(listWidth: number, codes = CODE_COLUMN): number {
  return listWidth - NAME_INSET - codes;
}

/** What a number at a row's end (`navCounts`) takes of its label's room: its digits and the gap before them; none for 0. */
export function numberRoom(n: number, scale = 1): number {
  return n ? SPACE.m + Math.ceil(textWidth(String(n), "regular", BODY * scale)) : 0;
}

/**
 * A row's label as the ≡ list sets it: a word wider than the row's `room` at the text size gets soft hyphens at its syllables,
 * so it breaks inside the row ("Anmeldungen" ran past an iPhone's edge at AX5, where the sheet is the screen's width). Every other
 * word stays whole, so at the usual sizes a label still wraps between words only.
 */
export function rowLabel(label: string, room: number, scale = 1): string {
  const wide = (word: string) => textWidth(word, "semibold", BODY * scale) > room;
  return label
    .split(" ")
    .map((word) => (wide(word) ? syllables(word).join("\u00AD") : word))
    .join(" ");
}

/**
 * A module's name after its code, as one label (off iOS, where the codes have a column of their own): the code keeps a line of its
 * own once it and the word bound to it (`typeset`) are wider than the row's `room` ("E210 Mikro I / I" beside a number, at 200 %).
 */
export function moduleLabel(code: string, name: string, room: number, scale = 1): string {
  const label = `${code} ${name}`.trim();
  const bound = Math.max(...unbreakable(label).map((piece) => textWidth(piece, "semibold", BODY * scale)));
  return bound > room ? label.replace(" ", "\n") : label;
}

/** A row of the ≡ list: where it starts and where it ends, from the list's top. A divider lies between two rows, in neither. */
export interface RowSpan {
  top: number;
  end: number;
  /** Its label's lines, where its label was measured (`measuredRows`); else `lineMiddles` tells them from its height. */
  lines?: number;
}

/**
 * The ≡ list's rows, from the list's top, in the list's order: the pages ≡ shows (`pageLabels`, by default the study's, Mensa
 * and Kontakte & Orte); where the semester has modules, after a divider the "Module" row and, while it is `open`, a row per module, one tap high or
 * more where the name wraps beside the code column (`codes` points, `codeColumn`); after a divider Einstellungen. A page's row
 * grows with the text size as a module's does (18.11.: at 44 pt a row from AX3 up, 61 and 78 pt drawn, a sheet ended through
 * "B290 Global Strategy" and "Postfach"). An estimate for the first frame: once drawn the list's own rows count
 * (`measuredRows`).
 * Most modules have no short name, so the name is the title ("Current Topics in Financial Accounting and Financial Analysis"),
 * shown whole instead of cut with "…".
 */
export function menuRows(
  names: readonly string[],
  listWidth: number,
  scale = 1,
  codes = CODE_COLUMN,
  open = true,
  pageLabels: readonly string[] = [...STUDY_PAGES, ...CAMPUS_PAGES].map((page) => page.label),
): RowSpan[] {
  const room = moduleRoom(listWidth, codes);
  const rows: RowSpan[] = [];
  let y = MENU_PADDING;
  const row = (height: number) => rows.push({ top: y, end: (y += height) });
  const lines = (label: string, width: number) =>
    row(Math.max(TAP, nameLines(label, width, scale) * bodyLine(scale) + 2 * SPACE.xs));
  const pages = (labels: readonly string[]) => labels.forEach((label) => lines(label, pageRoom(listWidth)));
  pages(pageLabels);
  if (names.length) {
    y += DIVIDER;
    // The Module row: its label on one line, as a page's.
    row(Math.max(TAP, bodyLine(scale) + 2 * SPACE.xs));
    if (open) for (const name of names) lines(name, room);
  }
  y += DIVIDER;
  pages([SETTINGS_PAGE.label]);
  return rows;
}

/**
 * One part of the ≡ list as drawn, in its order: its height once measured, whether it is a row (else the label or divider), and
 * a row's label's height once measured.
 */
export interface MenuPart {
  height: number | undefined;
  row: boolean;
  text?: number | undefined;
}

/**
 * The ≡ list's rows from the heights its parts were drawn at (SwiftUI's `onGeometryChange`), in the order of `menuRows`; null
 * until every part has been measured. The list's own numbers, where the estimate can't know the font's line height or how a
 * label wraps. A row whose label was measured counts its lines as the label's height over a `line` of text: below the default
 * text size two lines and their padding fit in a tap's height, where the row's height alone reads one (review, 21.11.).
 */
export function measuredRows(parts: readonly MenuPart[], line: number | null = null): RowSpan[] | null {
  const rows: RowSpan[] = [];
  let y = MENU_PADDING;
  for (const { height, row, text } of parts) {
    if (height === undefined) return null;
    const lines = text !== undefined && line ? { lines: Math.max(1, Math.round(text / line)) } : {};
    if (row) rows.push({ top: y, end: y + height, ...lines });
    y += height;
  }
  return rows;
}

/**
 * The rows stretched or shrunk evenly to a list drawn `height` pt tall (the panel's list as its scroll view measures it), so an
 * estimate the first frame uses, or parts measured while the panel was still growing out of ≡, still lie on the drawn rows.
 */
export function fitRows(rows: readonly RowSpan[], height: number): RowSpan[] {
  const inner = menuHeight(rows) - 2 * MENU_PADDING;
  if (height <= 0 || inner <= 0) return [...rows];
  const factor = (height - 2 * MENU_PADDING) / inner;
  const at = (y: number) => MENU_PADDING + (y - MENU_PADDING) * factor;
  return rows.map((row) => ({ ...row, top: at(row.top), end: at(row.end) }));
}

/** The panel's list as its scroll view measured it: its height, and how many rows it held then. */
export interface DrawnList {
  height: number;
  rows: number;
}

/**
 * `rows` fitted to the list as drawn (`fitRows`), only where `drawn` measured these rows: unfolding or folding the modules
 * changes the rows a frame or more before the scroll view measures the list again, and fitted to the old list's height, the
 * unfolded rows were squeezed into the folded list (the panel stayed short while the rows had grown) and the folded ones
 * stretched over the unfolded (glass with no rows at its foot), each for the frames until the new height came (Philip, 14.12.:
 * "it doesn't fold out cleanly but flashes first").
 */
export function drawnRows(rows: readonly RowSpan[], drawn: DrawnList | null): readonly RowSpan[] {
  return drawn && drawn.rows === rows.length ? fitRows(rows, drawn.height) : rows;
}

/** Height of the ≡ list (`menuRows`): where its last row ends, and the list's inset under it. */
export function menuHeight(rows: readonly RowSpan[]): number {
  return (rows.at(-1)?.end ?? 0) + MENU_PADDING;
}

/**
 * The middles of a row's lines of text, from the list's top: its label's lines, `line` pt each (`bodyLine`, or a one-line
 * label as drawn), stand centred in the row. Its lines as measured where known (`RowSpan.lines`); else a row a tap high holds
 * one line, and a taller one is its lines and its padding.
 */
export function lineMiddles({ top, end, lines: measured }: RowSpan, line: number): number[] {
  const height = end - top;
  const lines = measured ?? (height <= TAP ? 1 : Math.max(1, Math.round((height - 2 * SPACE.xs) / line)));
  return Array.from({ length: lines }, (_, i) => (top + end) / 2 + (i - (lines - 1) / 2) * line);
}

/**
 * How much of the ≡ list a panel or sheet with `room` pt for it shows (D120). The whole list where it fits, with no gap under it,
 * or where only the inset under the last row would be lost. A longer list, which scrolls, is shown down to the middle of the last
 * line of text whose upper half fits (`lineMiddles`, lines `line` pt high), so half a line at the foot says that more follows: a
 * foot flush on a row's end read as the whole list, and Einstellungen, the last row and the only way to the settings, went unseen
 * (review, 20.11.). Cut through its line's middle, the row reads as cut on purpose. A row of two lines is cut through one of them,
 * not between them, where its first line alone looked whole ("Kontakte &" over nothing), and the room under the cut that stays
 * unused is less than a row of one line (a divider more where one lies there): at the middle of a row of two it was up to 112 pt
 * (AX5, review 21.11.). Where not even the first line's half fits, the room.
 */
export function shownHeight(rows: readonly RowSpan[], room: number, line: number): number {
  if ((rows.at(-1)?.end ?? 0) <= room) return Math.min(menuHeight(rows), room);
  return (
    rows
      .flatMap((row) => lineMiddles(row, line))
      .filter((middle) => middle <= room)
      .at(-1) ?? room
  );
}

/** Whether a panel or sheet `height` pt tall for the list hides any of its rows, so that the list scrolls. */
export function hidesRows(rows: readonly RowSpan[], height: number): boolean {
  return height < (rows.at(-1)?.end ?? 0);
}

/**
 * The iPhone sheet's one height: the list's (plus the room above it), and never more than leaves a tap's height under the status
 * bar. iOS draws a sheet at its full-height detent opaque and edge to edge, at a smaller one as inset glass, so a second, large
 * detent turned the list solid white when pulled up (Philip, 11.11.: "when I scroll up it becomes larger and solid white"). A
 * longer list scrolls inside the sheet, which then ends halfway through a line (`shownHeight`). iOS measures a
 * detent above the home indicator's inset (`bottomInset`): without it a long list's sheet reached 34 pt higher and cut the
 * page's head in half (12.11.). The inset glass is the sheet drawn at about 96 %, 8 pt from the screen's edges (on a 402 pt
 * iPhone 387 pt wide, a 44 pt row 42 pt high), so its top edge lies about 20 pt lower than the detent says: at the cap 128 pt
 * from the top, not 106 (simulator, 12.11.).
 */
export function sheetHeight(
  rows: readonly RowSpan[],
  line: number,
  screenHeight: number,
  topInset: number,
  bottomInset: number,
): number {
  const cap = screenHeight - topInset - bottomInset - TAP;
  return SPACE.l + shownHeight(rows, cap - SPACE.l, line);
}
