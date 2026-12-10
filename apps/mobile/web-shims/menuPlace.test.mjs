import { describe, expect, it } from "vitest";
import { MENU_WIDTH, menuPlace } from "./menuPlace.js";

/** The Windows app's window at its default size. */
const WINDOW = { width: 1009, height: 670 };
const row = (top, height = 56, left = 404, right = 972) => ({ top, bottom: top + height, left, right });
const WIDE = { minWidth: MENU_WIDTH.min, maxWidth: MENU_WIDTH.max };

describe("menuPlace", () => {
  it("opens under its trigger, its right edge on the trigger's, a little apart from it", () => {
    expect(menuPlace(row(138), WINDOW)).toEqual({ top: 198, right: 37, ...WIDE, maxHeight: 670 - 194 - 4 - 12 });
  });

  it("opens above a trigger near the window's foot, where there is more room (Status at the foot of a sheet)", () => {
    const place = menuPlace(row(560), WINDOW);
    expect(place).toEqual({ bottom: 670 - 560 + 4, right: 37, ...WIDE, maxHeight: 560 - 4 - 12 });
    expect(place.top).toBeUndefined();
  });

  it("stays under the trigger while a short list's room fits there, even with more room above", () => {
    expect(menuPlace(row(400, 40), WINDOW).top).toBe(444);
  });

  it("opens rightwards from a small trigger near the window's left edge, whole inside the window", () => {
    const canteen = { top: 40, bottom: 64, left: 15, right: 165 };
    expect(menuPlace(canteen, WINDOW)).toEqual({ left: 15, ...WIDE, top: 68, maxHeight: 670 - 64 - 4 - 12 });
  });

  it("keeps clear of both edges in a narrow window", () => {
    const narrow = { width: 320, height: 740 };
    expect(menuPlace(row(100, 44, 0, 320), narrow)).toMatchObject({ left: 12, maxWidth: 320 - 12 - 12 });
    expect(menuPlace({ top: 100, bottom: 140, left: 250, right: 300 }, narrow).left).toBe(320 - 12 - MENU_WIDTH.min);
  });

  it("is never wider than the room it has, even below its usual least width", () => {
    expect(menuPlace(row(100, 44, 0, 180), { width: 180, height: 740 })).toMatchObject({ left: 12, minWidth: 156, maxWidth: 156 });
  });
});
