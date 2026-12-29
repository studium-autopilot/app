/** What a finger's way across a row means (`SwipeRow`): apart from the responder, so it is tested in Node. */

export type SwipeSide = "right" | "left";
type Sides = Readonly<Record<SwipeSide, boolean>>;

/** A tap trembles by a few points; a scroll is rarely this level. */
const OPENS_AT = 12;
const LEVEL = 1.8;
/** Letting go beyond this runs the action: far enough not to happen while scrolling, near enough for a thumb. */
const ARMED_AT = 96;
const ARMED_SHARE = 0.4;
/** Where nothing lies behind that side, the row gives a little and says so. */
const RESIST = 0.15;

const sideOf = (dx: number): SwipeSide => (dx > 0 ? "right" : "left");

/** Whether the move is a swipe of the row rather than a tap or the list's scroll. */
export const opensSwipe = (dx: number, dy: number, sides: Sides): boolean =>
  Math.abs(dx) > OPENS_AT && Math.abs(dx) > LEVEL * Math.abs(dy) && sides[sideOf(dx)];

export function swipeOutcome(
  dx: number,
  width: number,
  sides: Sides,
): { x: number; side: SwipeSide | null; armed: boolean } {
  if (dx === 0) return { x: 0, side: null, armed: false };
  const side = sideOf(dx);
  if (!sides[side]) return { x: dx * RESIST, side: null, armed: false };
  // A narrow list (a third of an iPad) needs no longer way than a phone.
  const threshold = width > 0 ? Math.min(ARMED_AT, width * ARMED_SHARE) : ARMED_AT;
  return { x: dx, side, armed: Math.abs(dx) >= threshold };
}
