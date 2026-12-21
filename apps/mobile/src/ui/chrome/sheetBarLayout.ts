import { textWidth } from "../text/textWidth";
import { typesetWords } from "../text/typeset";

/**
 * How a sheet's bar sets its buttons and title (`SheetBar`): all three in one row; the title on lines of its own under the
 * buttons where its words don't fit between them in the row's `TITLE_LINES` lines; the action on its own line under the cancel
 * as well where the two buttons don't fit side by side ("Abbrechen" and "Hinzufügen" at twice the size ran past a 320–373 pt
 * phone's window).
 */
export type SheetBarLayout = "row" | "under" | "stacked";

export interface SheetBarRoom {
  /** The bar's width inside its padding. */
  width: number;
  /** The left end's width (the cancel, or the empty end that keeps the title centred). */
  start: number;
  /** The right end's width (the action, a plain close, or an empty end). */
  end: number;
  /** The title's words, each as wide as it is drawn. */
  words: readonly number[];
  /** A space between two of the title's words. */
  space: number;
  /** The gap between the row's parts. */
  gap: number;
  /** The right end is an action that can take its own line; a plain close or an empty end has nothing to move. */
  action: boolean;
}

/**
 * How much of the ends' estimate (`textWidth`) SF Pro draws: the estimate runs about 2 % wide (`UNSEEN`). The labels never
 * shrink, so this is all the margin there is. Without it the bar stacked on a 393 pt phone at twice the size, where both labels
 * fit: 168 and 189 pt estimated and the gap, 366 in 361, but about 358 drawn.
 */
const DRAWN = 0.98;

/** The lines the title has in the row; where it needs more, it goes under the buttons, which leaves nothing to cut. */
export const TITLE_LINES = 2;

export function sheetBarLayout({ width, start, end, words, space, gap, action }: SheetBarRoom): SheetBarLayout {
  if (action && (start + end) * DRAWN + gap > width) return "stacked";
  return titleLines(words, space, width - start - end - 2 * gap) > TITLE_LINES ? "under" : "row";
}

/**
 * The lines words of these widths take at `width`, filled as a line fills: a word goes on the next line where it doesn't fit
 * after the last one; `Infinity` where a word fits no line. Every word counts, not only the longest: "Quellen und Interessen"
 * at twice the size on a 387–399 pt phone has room for "Interessen" between the buttons but needs three lines, and the row's two
 * ended in "Quellen / und …". Whole words only: a long word's soft hyphens could break it and save a line, so counting without
 * them errs towards the title under the buttons, never towards a cut.
 */
export function titleLines(words: readonly number[], space: number, width: number): number {
  let lines = 0;
  let used = 0;
  for (const word of words) {
    if (word > width) return Infinity;
    if (lines > 0 && used + space + word <= width) used += space + word;
    else {
      lines += 1;
      used = word;
    }
  }
  return lines;
}

/**
 * The title's words as wide as the bar's title draws them (semibold at `size`), and a space between two of them. The words are
 * those of the text `Txt` draws, set by `typeset`, split at plain spaces only: a module code and the word after it are one
 * there ("B220 Marketing"), and no line parts them. Counted apart, "E210 Mikro II" at twice the size on a 393 pt phone took
 * the row's two lines, and the bound "E210 Mikro" pushed "Fertig" out of the window.
 */
export function titleWords(title: string, size: number): Pick<SheetBarRoom, "words" | "space"> {
  return {
    words: typesetWords(title).map((word) => textWidth(word, "semibold", size)),
    space: textWidth(" ", "semibold", size),
  };
}

/** A part of the bar's row: the start (the cancel, or an empty end), the title, the end (the action, a plain close, or an empty end). */
export type SheetBarPart = "start" | "title" | "end";

/** What a sheet's bar is made of (`SheetBar`'s elements; widths in the tests). */
export interface SheetBarElements<T> {
  /** The bar cancels ("Abbrechen" on the left) rather than closing on the right ("Fertig"). */
  cancels: boolean;
  close: T;
  title: T;
  action: T | null;
  /** An end with nothing in it, which keeps a short title centred. */
  empty: () => T;
}

/** What a sheet's bar draws, and nothing else. */
export interface SheetBarDrawn<T> {
  /** The row's parts in order, each named (React's key); the row's gap stands between each two. */
  row: Array<{ part: SheetBarPart; element: T }>;
  /** The action on a line of its own under the row, at the right. */
  ownLine: T | null;
  /** The title on a line of its own under the buttons. */
  under: T | null;
}

/**
 * What the bar draws at `layout`: all three parts in one row; where the title is under, the two ends alone, pushed apart, so one gap
 * stands between them as `sheetBarLayout` counts (an empty title slot left between them put a gap on both its sides: "Hinzufügen"
 * ran 5 pt into a 393 pt phone's margin at twice the size); where the action is stacked, the start alone in the row. The cancel
 * starts the row, the action or else a plain close ends it; an end with neither is empty.
 */
export function sheetBarParts<T>(
  layout: SheetBarLayout,
  { cancels, close, title, action, empty }: SheetBarElements<T>,
): SheetBarDrawn<T> {
  const element: Record<SheetBarPart, () => T> = {
    start: () => (cancels ? close : empty()),
    title: () => title,
    end: () => action ?? (cancels ? empty() : close),
  };
  const parts: SheetBarPart[] =
    layout === "row" ? ["start", "title", "end"] : layout === "under" ? ["start", "end"] : ["start"];
  return {
    row: parts.map((part) => ({ part, element: element[part]() })),
    ownLine: layout === "stacked" ? action : null,
    under: layout === "row" ? null : title,
  };
}
