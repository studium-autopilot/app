import { withoutMark } from "../../../../ui/text";
import type { RoadLine } from "./roadModel";

/** Heute's small text, and how far iOS lets the system's face reach over and under its baseline, for each point of its size. */
export const TEXT = 12;
const OVER = 0.952;
const UNDER = 0.241;

/** Lines under each other as iOS sets them in Heute's boxes, to the pixel: the road's words become those words in place. */
export function linesFrom(of: { x: number; y: number; room: number; line: number; size: number; pixel: number }) {
  const { x, room, line, size, pixel } = of;
  const lines: RoadLine[] = [];
  let y = of.y;
  const base = (line - (OVER + UNDER) * size) / 2 + OVER * size;
  return {
    lines,
    y: () => y,
    say: (words: string, bold: boolean, tone: RoadLine["tone"], struck = false) => {
      const { text, marked } = withoutMark(words);
      lines.push({ text, x, y: y + base, room, size, bold, tone, struck, marked });
      // A line's height is rounded up to the next pixel.
      y += line + pixel;
    },
  };
}
