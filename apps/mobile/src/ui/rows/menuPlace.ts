/**
 * Pure geometry for placing an anchored pull-down menu card (`MenuPopover.tsx`) from its trigger's window rect and the window's
 * size: below the trigger while enough room fits there, otherwise above it, clamped inside the window margins.
 */
export interface TriggerRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface WindowSize {
  width: number;
  height: number;
}

export interface MenuPlacement {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
}

export const MENU_WIDTH = { min: 200, max: 360 };
export const MENU_INSET = 4;
const MENU_GAP = 4;
const WINDOW_MARGIN = 12;
const MENU_ROOM = 160;

const widths = (room: number) => ({
  minWidth: Math.min(MENU_WIDTH.min, room),
  maxWidth: Math.min(MENU_WIDTH.max, room),
});

export function menuPlace(trigger: TriggerRect, { width, height }: WindowSize): MenuPlacement {
  const below = Math.max(0, height - trigger.bottom - MENU_GAP - WINDOW_MARGIN);
  const above = Math.max(0, trigger.top - MENU_GAP - WINDOW_MARGIN);
  const vertical =
    below >= MENU_ROOM || below >= above
      ? { top: trigger.bottom + MENU_GAP, maxHeight: below }
      : {
          bottom: Math.max(WINDOW_MARGIN, height - trigger.top + MENU_GAP),
          maxHeight: Math.max(0, Math.min(above, height - 2 * WINDOW_MARGIN)),
        };
  if (trigger.right - WINDOW_MARGIN >= MENU_WIDTH.max) {
    const right = Math.max(WINDOW_MARGIN, width - trigger.right);
    return { right, ...widths(Math.max(0, width - right - WINDOW_MARGIN)), ...vertical };
  }
  const left = Math.max(WINDOW_MARGIN, Math.min(trigger.left, width - WINDOW_MARGIN - MENU_WIDTH.min));
  return { left, ...widths(Math.max(0, width - left - WINDOW_MARGIN)), ...vertical };
}
