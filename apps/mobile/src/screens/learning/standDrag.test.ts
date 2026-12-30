import { describe, expect, it } from "vitest";
import { dragged, moved, tapped } from "./standDrag";

describe("a finger on a stand bar", () => {
  it("fills up to the tapped chapter, and takes the last one back", () => {
    expect(tapped(130, 400, 4, 0)).toBe(2);
    expect(tapped(130, 400, 4, 3), "back to an earlier chapter").toBe(2);
    expect(tapped(130, 400, 4, 2), "the last understood one again").toBe(1);
    expect(tapped(10, 400, 4, 1), "the first again: none").toBe(0);
    expect(tapped(400, 400, 4, 0), "the bar's very end").toBe(4);
  });

  it("drags the handle to the nearest edge, to none and to all", () => {
    expect([-20, 40, 60, 349, 351, 500].map((x) => dragged(x, 400, 4))).toEqual([0, 0, 1, 3, 4, 4]);
  });

  it("leaves a finger that goes up or down first to the page's scrolling, for the whole touch", () => {
    const down = { x: 100, y: 20, along: null };
    expect(moved(down, 103, 22).along, "still a tap").toBeNull();
    expect(moved(down, 140, 25).along).toBe(true);
    const scrolls = moved(down, 105, 60);
    expect(scrolls.along).toBe(false);
    expect(moved(scrolls, 300, 60).along).toBe(false);
  });
});
