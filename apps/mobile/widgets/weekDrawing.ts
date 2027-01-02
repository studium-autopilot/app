/**
 * The week's grid for Windows' widget board, whose cards (Adaptive Cards) know no grid: the large iOS widget's (`WeekWidget.tsx`) as an
 * SVG picture, from the same props and with its numbers (`WEEK_LAYOUT`). What it shows stands in words beside it (`weekWords`), for
 * screen readers.
 */
import { type Face, textWidth } from "../src/ui/text";
import type { SchemeColours, WeekCell, WeekGroup, WeekLine, WeekProps } from "./props";
import { boxSpace, WEEK_LAYOUT } from "./weekBox";
import type { WidgetSize } from "./size";

const L = WEEK_LAYOUT;
/** From a line's top to its baseline, at 10 pt. */
const BASELINE = 9.5;

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

interface TextLook {
  size?: number;
  weight?: number;
  anchor?: "start" | "middle" | "end";
  struck?: boolean;
  /** The line's width where it would run past its box. */
  held?: number;
}

function text(x: number, y: number, fill: string, content: string, look: TextLook = {}): string {
  const { size = L.textSize, weight = 400, anchor = "start", struck = false, held } = look;
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${struck ? ' text-decoration="line-through"' : ""}${held === undefined ? "" : ` textLength="${held}" lengthAdjust="spacingAndGlyphs"`}>${content}</text>`;
}

const rect = (x: number, y: number, width: number, height: number, fill: string, more = "") =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"${more}/>`;

const WEIGHT: Readonly<Record<WeekLine["tone"], number>> = { name: 600, note: 700, room: 400 };

const FACE: Readonly<Record<WeekLine["tone"], Face>> = { name: "semibold", note: "bold", room: "regular" };
/** Windows' own typeface, which the board writes in too. */
const FONT = "Segoe UI Variable Text, Segoe UI, sans-serif";

/** How wide `words` are in `font` (as CSS says it), in pixels. */
export type Measure = (words: string, font: string) => number;

/**
 * A box's lines are set to shrink a little where they must (`boxContent`), which a picture's text doesn't do by itself. Measured, as
 * `textWidth` counts the iPhone's letters: Windows' run up to an eighth narrower.
 */
function heldTo(room: number, { text: words, tone, after }: WeekLine, measure?: Measure): { held: number } | undefined {
  const width = (part: string, as: WeekLine["tone"]) =>
    measure?.(part, `${WEIGHT[as]} ${L.textSize}px ${FONT}`) ?? textWidth(part, FACE[as], L.textSize);
  return width(words, tone) + width(after, "room") > room ? { held: Math.round(room * 10) / 10 } : undefined;
}

/** What every text is drawn with. */
interface Pen {
  c: SchemeColours;
  measure?: Measure;
}

/** One line of a box, its room (`after`) behind it in the quieter colour. */
function line(
  x: number,
  y: number,
  fill: string,
  words: WeekLine,
  struck: boolean,
  { c, measure }: Pen,
  width: number,
) {
  const { tone, after } = words;
  const room = after ? `<tspan font-weight="400" fill="${c.muted}">${escape(after)}</tspan>` : "";
  return text(x, y + BASELINE, fill, escape(words.text) + room, {
    ...{ weight: WEIGHT[tone], struck: struck && tone === "name" },
    ...heldTo(width - x - L.padTrailing, words, measure),
  });
}

/** A module in a shared box: its colours as `WeekWidget.tsx`'s `groupView` gives them. */
function groupLineColour(group: WeekGroup, tone: WeekLine["tone"], c: SchemeColours): string {
  if (tone === "room") return c.muted;
  return (tone === "name") === group.flagged ? c.text : c.swatches[group.swatch].text;
}

function sharedBox(cell: WeekCell, x: number, y: number, width: number, height: number, pen: Pen): string {
  const { c } = pen;
  const { fill, edge } = c.swatches.quiet;
  const parts = [rect(x + 0.5, y + 0.5, width - 1, height - 1, fill, ` rx="3" stroke="${edge}"`)];
  const left = x + L.sharedBorder + L.padLeading;
  let top = y + L.sharedBorder + L.padTop;
  for (const group of cell.groups) {
    parts.push(rect(left, top + 1, L.bar, Math.max(8, group.lines.length * L.line - 4), c.swatches[group.swatch].edge));
    for (const one of group.lines) {
      parts.push(
        line(left + L.bar + L.barGap, top, groupLineColour(group, one.tone, c), one, group.struck, pen, width),
      );
      top += L.line;
    }
  }
  if (cell.more) parts.push(text(left, top + BASELINE, c.text, escape(cell.more), { weight: 600 }));
  return parts.join("");
}

function box(cell: WeekCell, x: number, y: number, width: number, height: number, pen: Pen): string {
  const { c } = pen;
  if (cell.shared) return sharedBox(cell, x, y, width, height, pen);
  const { fill, edge, text: lead } = c.swatches[cell.swatch];
  const frame = cell.outlined ? rect(x + 0.5, y + 0.5, width - 1, height - 1, "none", ` rx="3" stroke="${edge}"`) : "";
  const lines = cell.lines.map((one, i) =>
    line(
      x + L.edge + L.padLeading,
      y + L.padTop + i * L.line,
      one.tone === "name" || cell.flagged ? lead : c.muted,
      one,
      cell.struck,
      pen,
      width,
    ),
  );
  return rect(x, y, width, height, fill, ' rx="3"') + rect(x, y, L.edge, height, edge) + frame + lines.join("");
}

/** The picture's size on a widget of `size`: the widget's less its margins and its heading. */
export const weekPicture = ({ width, height }: WidgetSize): WidgetSize => ({
  width: width - 2 * L.margin,
  height: height - 2 * L.margin - L.head - L.gap,
});

/** The grid as SVG in `c`'s colours, set for a widget of `size` as `props` are. */
export function weekDrawing(props: WeekProps, c: SchemeColours, size: WidgetSize, measure?: Measure): string {
  const { width, height } = weekPicture(size);
  const { column, row } = boxSpace(size, props.hours.length);
  const top = L.dayLabels + L.gap;
  const dayAt = (day: number) => L.hourColumn + L.columnGap + day * (column + L.columnGap);
  const rowAt = (block: number) => top + block * (row + L.rowGap);
  const days = props.days.map((day, i) => {
    const x = dayAt(i);
    const label = text(x + column / 2, 11, day.today ? c.accentText : c.muted, escape(day.label), {
      size: 11,
      weight: day.today ? 700 : 600,
      anchor: "middle",
    });
    const ground = day.today ? rect(x, top, column, height - top, c.today, ' rx="4"') : "";
    const boxes = day.blocks.flatMap((cells, block) => {
      const own = (column - (cells.length - 1) * L.cellGap) / Math.max(1, cells.length);
      return cells.map((cell, k) => {
        const at = x + k * (own + L.cellGap);
        // A text the board's font sets wider than the phones' ends at its box.
        return `<svg x="${at}" y="${rowAt(block)}" width="${own}" height="${row}">${box(cell, 0, 0, own, row, { c, measure })}</svg>`;
      });
    });
    return label + ground + boxes.join("");
  });
  const hours = props.hours.map((hour, block) =>
    text(L.hourColumn, rowAt(block) + 8, c.faint, escape(hour), { size: 9, anchor: "end" }),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="${FONT}">${days.join("")}${hours.join("")}</svg>`;
}

const lineWords = (lines: readonly WeekLine[]) => lines.map(({ text: words, after }) => words + after).join(" ");

/** The week in words: "Mo 16.: 8 Uhr BWL HS 25, 14 Uhr …". */
export function weekWords(props: WeekProps): string {
  return props.days
    .map((day) => {
      const said = day.blocks.flatMap((cells, block) =>
        cells
          .map((cell) => [
            ...cell.groups.map((group) => lineWords(group.lines)),
            lineWords(cell.shared ? [] : cell.lines),
            cell.moreLabel,
          ])
          .map((parts) => parts.filter(Boolean).join(", "))
          // A session's continuation says nothing.
          .filter(Boolean)
          .map((words) => `ab ${props.hours[block]} Uhr ${words}`),
      );
      return `${day.label} ${said.join("; ") || "nichts"}`;
    })
    .join(". ");
}
