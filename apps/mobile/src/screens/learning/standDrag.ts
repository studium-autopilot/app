/**
 * A finger on a stand bar (`StandBar`): a tap on a chapter says "understood up to here", on the last understood one takes it back;
 * a drag along the bar moves the handle from edge to edge, also to none. A finger that moves up or down first scrolls the page.
 */
import { TAP_SLOP } from "../../ui/charts/pure";

export interface StandTouch {
  x: number;
  y: number;
  /** Along the bar: it drags. Null: not decided yet. */
  along: boolean | null;
}

const within = (n: number, chapters: number) => Math.max(0, Math.min(chapters, n));

/** The stand after a tap at `x` of a bar `width` wide. */
export function tapped(x: number, width: number, chapters: number, stand: number): number {
  const chapter = within(Math.floor((x / width) * chapters), chapters - 1);
  return stand === chapter + 1 ? chapter : chapter + 1;
}

/** The stand under a dragging finger: the nearest edge between two chapters. */
export const dragged = (x: number, width: number, chapters: number): number =>
  within(Math.round((x / width) * chapters), chapters);

/** Whether a touch that moved to `x`, `y` drags the handle; decided once, by the direction it left the tap's slop in. */
export function moved(touch: StandTouch, x: number, y: number): StandTouch {
  if (touch.along !== null) return touch;
  const dx = Math.abs(x - touch.x);
  const dy = Math.abs(y - touch.y);
  return dx < TAP_SLOP && dy < TAP_SLOP ? touch : { ...touch, along: dx > dy };
}
