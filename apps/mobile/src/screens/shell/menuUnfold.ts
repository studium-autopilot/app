import { lineMiddles, MENU_PADDING, menuHeight, type RowSpan } from "./menuHeight";

/** The panel's view of its list: how far it is scrolled and how tall it is. */
export interface ListView {
  offset: number;
  height: number;
}

/**
 * Where the iPad's panel scrolls once the "Module" row (`rows[module]`) has unfolded the modules under it: where not even half
 * the first module's first line shows above the panel's foot, the Module row goes to the panel's top, as Heute stands there, or
 * as near as the list's end allows, so the modules show under it. Else, and when that would scroll up, null: the panel stays;
 * null too where no module follows right under the row (folded, a divider and Einstellungen do). A panel that scrolled already
 * at AX3 ended halfway through the Module row, and a tap on its visible half unfolded all six modules under the foot, where
 * nothing changed on screen but the chevron (review, 21.11.). `line` is a line of the rows' text.
 */
export function unfoldOffset(rows: readonly RowSpan[], module: number, line: number, view: ListView): number | null {
  const head = rows[module];
  const first = rows[module + 1];
  if (!head || !first || first.top > head.end) return null;
  if ((lineMiddles(first, line)[0] ?? first.top) <= view.offset + view.height) return null;
  const target = Math.min(head.top - MENU_PADDING, Math.max(0, menuHeight(rows) - view.height));
  return target > view.offset ? target : null;
}
