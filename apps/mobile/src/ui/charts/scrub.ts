/**
 * A chart's pick while a finger is on it (`useScrub`): `index` the picked cell, `before` the pick the touch began from, `touch`
 * where it began. A tap picks the cell when the finger lifts where it went down; a drag along the chart (sideways first) picks
 * the cell under the finger as it moves. A touch that moves up or down first is a scroll and picks nothing, whether or not the
 * scroll view takes it over: a swipe that began on Karteikarten' Fällig still picked its first day (review o4: "So 15.11.: 0
 * Karten" after an ordinary scroll).
 */
export interface ScrubState {
  index: number | null;
  before: number | null;
  touch: { x: number; y: number; cell: number; along: boolean } | null;
}

export type ScrubEvent =
  | { kind: "down"; cell: number; x: number; y: number }
  | { kind: "move"; cell: number; x: number; y: number }
  | { kind: "up" }
  | { kind: "scrolled" }
  | { kind: "pick"; index: number | null };

/** How far a finger may move and still tap, in points (iOS's own allowance is about 10). */
export const TAP_SLOP = 10;

export function scrubStep(state: ScrubState, event: ScrubEvent): ScrubState {
  switch (event.kind) {
    case "down":
      return {
        index: state.index,
        before: state.index,
        touch: { x: event.x, y: event.y, cell: event.cell, along: false },
      };
    case "move": {
      const { touch } = state;
      if (!touch) return state;
      if (touch.along) return { ...state, index: event.cell };
      const dx = Math.abs(event.x - touch.x);
      const dy = Math.abs(event.y - touch.y);
      if (dx < TAP_SLOP && dy < TAP_SLOP) return state;
      return dx > dy
        ? { ...state, index: event.cell, touch: { ...touch, along: true } }
        : { ...state, index: state.before, touch: null };
    }
    case "up": {
      const index = state.touch && !state.touch.along ? state.touch.cell : state.index;
      return { index, before: index, touch: null };
    }
    case "scrolled":
      return { index: state.before, before: state.before, touch: null };
    case "pick":
      return { index: event.index, before: event.index, touch: null };
  }
}

/** The cell (`column * rows + row`) under a point of a touch area `size` points large; null before it has a size. */
export function scrubCell(
  x: number,
  y: number,
  size: { width: number; height: number },
  columns: number,
  rows: number,
): number | null {
  if (columns <= 0 || size.width <= 0 || size.height <= 0) return null;
  const cell = (offset: number, length: number, count: number) =>
    Math.max(0, Math.min(count - 1, Math.floor((offset / length) * count)));
  return cell(x, size.width, columns) * rows + cell(y, size.height, rows);
}
