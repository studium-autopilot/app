import { describe, expect, it } from "vitest";
import { concentric, enclosing, RADIUS, SYSTEM_RADIUS } from "./radius";

describe("concentric", () => {
  it("rounds a shape inset in a container at the container's radius less the inset", () => {
    expect(concentric(30, 8)).toBe(22);
    expect(concentric(RADIUS.card, 2)).toBe(8);
  });

  it("gives the ≡ menu's selected row a curve that follows the popover: a capsule on a 44 pt row, never the control's 8", () => {
    // Philip, 18.11.: a row rounded at 8 inside the popover's ~30 looked pinched at the corner.
    expect(concentric(SYSTEM_RADIUS.popover, 8)).toBeGreaterThanOrEqual(22);
    expect(concentric(SYSTEM_RADIUS.sheet, 8)).toBeGreaterThanOrEqual(22);
    expect(concentric(RADIUS.menu, 8)).toBe(22);
  });

  it("keeps the shape's own radius where the inset is as deep as the container's curve or deeper", () => {
    expect(concentric(RADIUS.card, 16)).toBe(RADIUS.mark);
    expect(concentric(RADIUS.card, 8, RADIUS.control)).toBe(RADIUS.control);
    expect(concentric(RADIUS.card, 12, 0)).toBe(0);
  });
});

describe("enclosing", () => {
  it("rounds a frame around a shape at the shape's radius plus the gap", () => {
    expect(enclosing(RADIUS.mark, 3.5)).toBe(5.5);
    expect(concentric(enclosing(RADIUS.day, 2), 2)).toBe(RADIUS.day);
  });
});

describe("RADIUS", () => {
  it("is a scale: each role rounder than the one before", () => {
    const values = Object.values(RADIUS);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(new Set(values).size).toBe(values.length);
  });
});
