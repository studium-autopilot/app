/**
 * Web harness and Windows app (`swift-ui.js`): where a pull-down menu's open list stands in the window, from its trigger's
 * rectangle and the window's size.
 */

/** A menu's list: as wide as its longest choice within these, a little apart from its trigger and from the window's edges. */
export const MENU_WIDTH = { min: 200, max: 360 };
const MENU_GAP = 4;
const WINDOW_MARGIN = 12;
/** Below the trigger while this much fits there, else above it where there is more room. */
const MENU_ROOM = 160;
export const MENU_INSET = 4;

/** The list's width within its room: never wider than that, even where the room is less than the list's usual least. */
const widths = (room) => ({ minWidth: Math.min(MENU_WIDTH.min, room), maxWidth: Math.min(MENU_WIDTH.max, room) });

/**
 * Where the open list stands: under the trigger, and above it where the window has no room below; its right edge on the
 * trigger's (a row's choice and chevron sit at its right end) where the widest list fits to the left of that, else its left edge
 * on the trigger's (a small trigger near the window's left edge: the Mensa's canteen). Never past the window's edges, scrolling
 * inside past that.
 */
export function menuPlace(trigger, { width, height }) {
  const below = height - trigger.bottom - MENU_GAP - WINDOW_MARGIN;
  const above = trigger.top - MENU_GAP - WINDOW_MARGIN;
  const vertical = below >= MENU_ROOM || below >= above
    ? { top: trigger.bottom + MENU_GAP, maxHeight: below }
    : { bottom: height - trigger.top + MENU_GAP, maxHeight: above };
  if (trigger.right - WINDOW_MARGIN >= MENU_WIDTH.max) {
    const right = Math.max(WINDOW_MARGIN, width - trigger.right);
    return { right, ...widths(width - right - WINDOW_MARGIN), ...vertical };
  }
  const left = Math.max(WINDOW_MARGIN, Math.min(trigger.left, width - WINDOW_MARGIN - MENU_WIDTH.min));
  return { left, ...widths(width - left - WINDOW_MARGIN), ...vertical };
}
