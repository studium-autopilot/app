import { describe, expect, it } from "vitest";
import { MENU_WIDTH, menuPlace } from "./menuPlace";

describe("menuPlace", () => {
  it("opens below the trigger and right-aligned when room allows", () => {
    const place = menuPlace({ top: 100, bottom: 144, left: 600, right: 980 }, { width: 1000, height: 800 });
    expect(place.top).toBe(148);
    expect(place.right).toBe(20);
    expect(place.minWidth).toBe(MENU_WIDTH.min);
    expect(place.maxWidth).toBe(MENU_WIDTH.max);
  });

  it("flips above the trigger when little room remains below", () => {
    const place = menuPlace({ top: 700, bottom: 744, left: 20, right: 160 }, { width: 400, height: 800 });
    expect(place.top).toBeUndefined();
    expect(place.bottom).toBe(104);
    expect(place.left).toBe(20);
    expect(place.maxHeight).toBe(684);
  });

  it("clamps horizontal placement inside narrow windows", () => {
    const place = menuPlace({ top: 80, bottom: 120, left: 250, right: 310 }, { width: 320, height: 600 });
    expect(place.left).toBe(108);
    expect(place.left! + place.minWidth).toBeLessThanOrEqual(320 - 12);
  });

  it("caps upward maxHeight to usable window height when the window shrinks below a stale anchor", () => {
    const place = menuPlace({ top: 700, bottom: 744, left: 20, right: 200 }, { width: 800, height: 400 });
    expect(place.bottom).toBe(12);
    expect(place.maxHeight).toBe(400 - 24);
  });
});
