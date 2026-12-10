import { describe, expect, it } from "vitest";
import { measuredRows, menuHeight } from "./menuHeight";
import { unfoldOffset } from "./menuUnfold";

/** The list's pages above the Module row, which is row 10. */
const MODULE_ROW = 10;
const DIVIDER = { height: 17, row: false };

/**
 * The list as drawn on web in an iPad Air's panel (1180 x 820 pt, 343 pt wide at AX3, 2.35): pages 61 pt, "Kontakte & Orte"
 * over two lines (114), the Module row 61; unfolded, the six demo modules under it (two of them over two lines), then
 * Einstellungen.
 */
function ax3(open: boolean) {
  const row = (height: number) => ({ height, row: true });
  return measuredRows([
    ...[61, 61, 61, 61, 61, 61, 61, 61, 61, 114].map(row),
    DIVIDER,
    row(61),
    ...(open ? [114, 114, 61, 61, 61, 114].map(row) : []),
    DIVIDER,
    row(61),
  ]) ?? [];
}
/** At AX3 the folded panel ends halfway through the Module row (D120); unfolding leaves the panel as tall. */
const PANEL = 718.5;

describe("the iPad's panel when the modules unfold", () => {
  it("scrolls when the first module would lie under the foot: a tap on the half-visible Module row (review, 21.11.)", () => {
    const rows = ax3(true);
    expect(rows[MODULE_ROW]).toEqual({ top: 688, end: 749 });
    // The list ends before the Module row could reach the top: it scrolls to its end, every module and Einstellungen shown.
    const offset = unfoldOffset(rows, MODULE_ROW, 53, { offset: 0, height: PANEL });
    expect(offset).toBe(menuHeight(rows) - PANEL);
    expect((rows[MODULE_ROW]?.top ?? NaN) - (offset ?? NaN)).toBeGreaterThan(0);
  });

  it("puts the Module row at the panel's top, as Heute stands there, where the list goes on far enough", () => {
    const rows = ax3(true);
    // A panel of 400 pt, the Module row in its lower half and its modules under the foot.
    expect(unfoldOffset(rows, MODULE_ROW, 53, { offset: 300, height: 400 })).toBe(688 - 8);
  });

  it("stays where the first module's first line shows at least half, as when the unfolded list now scrolls at the default size", () => {
    const rows = ax3(true);
    expect(unfoldOffset(rows, MODULE_ROW, 53, { offset: 0, height: 1000 })).toBeNull();
    // The foot right through the first module's first line, as the D120 cut leaves it: half of it shows.
    expect(unfoldOffset(rows, MODULE_ROW, 53, { offset: 0, height: 749 + 4 + 26.5 })).toBeNull();
    expect(unfoldOffset(rows, MODULE_ROW, 53, { offset: 0, height: 749 + 4 + 26.5 - 1 })).toBe(menuHeight(rows) - (749 + 29.5));
  });

  it("never scrolls up, and does nothing without modules under the row", () => {
    const rows = ax3(true);
    expect(unfoldOffset(rows, MODULE_ROW, 53, { offset: 700, height: 40 })).toBeNull();
    expect(unfoldOffset(ax3(false), MODULE_ROW, 53, { offset: 0, height: PANEL })).toBeNull();
  });
});
