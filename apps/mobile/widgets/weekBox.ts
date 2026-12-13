/**
 * What a box of the large widget "Woche" says: its module, named as the app's week names it (Philip, 16.11.: every box names its
 * module, no legend; "There is enough space even on iPhone you just have to use the space well"). The app's own rules set its
 * lines (`boxContent`, the module's name by `moduleShortName`): the name whole, in a shorter form where one exists, then "Fällt
 * aus" or the cohort's word, then the room; where no form of the name fits the box, its first whole words, else its code, which
 * shrinks to fit as a narrow box's code always did. Never "…", never half a word, a word broken only into pieces of four
 * letters at least.
 *
 * The extension can't measure text, so the app sets the lines for the boxes the widget has on this device (`size.ts`), from the
 * layout's numbers below. `WeekWidget.tsx` draws with the same numbers but can't import them: change both together.
 */
import type { WidgetSession } from "@studium-autopilot/core";
import { boxContent } from "../src/ui/boxContent";
import { roomForm } from "../src/ui/boxLines";
import { COURSE_KIND_LABEL } from "../src/ui/labels";
import { textWidth } from "../src/ui/textWidth";
import { unofficialLabel } from "../src/ui/unofficial";
import { roomStyleFor } from "../src/ui/weekBoxes";
import type { WeekLine } from "./props";
import type { WidgetSize } from "./size";

/** `WeekWidget.tsx`'s geometry, in points. */
export const WEEK_LAYOUT = {
  /** The content margin iOS keeps around a home-screen widget. */
  margin: 16,
  /** Between the head, the day labels and the grid. */
  gap: 4,
  /** "Woche" (13 pt) beside "KW 46" (12 pt). */
  head: 16,
  /** "Mo 16." (11 pt). */
  dayLabels: 14,
  /**
   * The hours' column and the gaps beside the days: so narrow that an iPad mini's column (the narrowest, 50 pt) gives a box's text
   * as much room as an iPhone SE's week box, for which the short names (`data/short-names.json`) are made.
   */
  hourColumn: 12,
  columnGap: 2,
  rowGap: 2,
  cellGap: 1,
  /**
   * A box's coloured edge, and its padding before, after and above the text: 1 pt beside it, as a narrow box of the app's week
   * keeps (`boxFrame`; with 3, "abschluss" fit no line).
   */
  edge: 3,
  padLeading: 1,
  padTrailing: 1,
  padTop: 2,
  /**
   * A shared box (`weekShared.ts`): a 1 pt frame round its neutral fill, and per module a 3 pt bar in its colour down its lines,
   * 2 pt before the text, as a phone's shared box in the app (`parallelFrame`).
   */
  sharedBorder: 1,
  bar: 3,
  barGap: 2,
  /** Every line of a box is 10 pt, 12 pt apart (SF Pro's ascender and descender at 10 pt: 11.9). */
  textSize: 10,
  line: 12,
  /** How far a line may shrink to fit (`minimumScaleFactor`): only a code in a box too narrow for it needs more than a little. */
  minScale: 0.6,
} as const;

/** The size `textWidth` and `boxContent` measure at: a box's widths are scaled to it. */
const MEASURED_AT = 12;
export const toMeasured = (points: number) => (points * MEASURED_AT) / WEEK_LAYOUT.textSize;

/** The space a day's column and its boxes have in a grid of `rows` block rows on a widget of `size`. */
export interface BoxSpace {
  /** A day's column, in points. */
  column: number;
  /** A block row's height, in points. */
  row: number;
  /** The lines a box holds. */
  lines: number;
}

export function boxSpace(size: WidgetSize, rows: number): BoxSpace {
  const L = WEEK_LAYOUT;
  const width = size.width - 2 * L.margin;
  const grid = size.height - 2 * L.margin - L.head - L.dayLabels - 2 * L.gap;
  const column = (width - L.hourColumn - 5 * L.columnGap) / 5;
  const row = (grid - (rows - 1) * L.rowGap) / rows;
  return { column, row, lines: Math.max(1, Math.floor((row - L.padTop) / L.line)) };
}

/** The text width of a box among `cells` side by side in a day's `column`, in points. */
export function textSpace(column: number, cells: number): number {
  const L = WEEK_LAYOUT;
  return (column - (cells - 1) * L.cellGap) / cells - L.edge - L.padLeading - L.padTrailing;
}

/**
 * The lines of `session`'s box, `width` points of text wide (`textSpace`) and `lines` high, in a day's `column`. A session without
 * a module is named by its kind ("Tutorium"): never by its course title, which a widget doesn't show.
 */
export function boxText(session: WidgetSession, width: number, lines: number, column: number): WeekLine[] {
  const cancelled = session.cancelReason !== null;
  const style = roomStyleFor(toMeasured(column));
  // A room the cohort names is written as the grid writes its rooms ("HS 21").
  const hint = cancelled ? null : unofficialLabel(session.unofficial, (room) => roomForm(room, style));
  const code = session.moduleCode ?? null;
  const measured = toMeasured(width);
  const content = boxContent({
    code: null,
    lastCode: code,
    shortCode: session.shortCode ?? null,
    // Words break into pieces of four letters only, else the box says its code, as a 45-minute box of the app's week: "Ma- /
    // the" in half a column read as fragments.
    brief: true,
    name: session.moduleName ?? code ?? COURSE_KIND_LABEL[session.kind],
    room: session.room ?? (session.online ? "online" : null),
    style,
    // A widget has no ⓘ to tap: the cohort's word says "inoffiziell" in words.
    note: cancelled ? ["Fällt aus"] : hint ? [hint] : [],
    noteFace: "bold",
    kind: null,
    width: measured,
    lines,
  });
  const line = (text: string, tone: WeekLine["tone"], after = ""): WeekLine => ({ text, tone, after });
  const name = content.name.map((text, i) => line(text, "name", i === content.name.length - 1 ? (content.roomInline ?? "") : ""));
  if (content.code) name.unshift(line(content.shortCode ?? code ?? "", "name"));
  const said = [...name, ...(content.note ?? []).map((text) => line(text, "note")), ...(content.room ?? []).map((text) => line(text, "room"))];
  if (said.length || !code) return said;
  // Not even the code fits whole: it shrinks to fit (`minScale`), without its programme's prefix where the whole would need more
  // and the catalog shortens it (`WidgetSession.shortCode`).
  return [line(textWidth(code, "semibold") * WEEK_LAYOUT.minScale <= measured ? code : (session.shortCode ?? code), "name")];
}
