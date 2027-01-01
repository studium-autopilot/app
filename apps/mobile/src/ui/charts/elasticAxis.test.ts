import { describe, expect, it } from "vitest";
import { elasticAxis } from "./elasticAxis";

const at = (hours: number, minutes = 0) => hours * 60 + minutes;
const axisOf = (...args: Parameters<typeof elasticAxis>) => {
  const axis = elasticAxis(...args);
  if (!axis) throw new Error("no axis");
  return axis;
};

describe("elasticAxis", () => {
  it("has no axis for a day without a time", () => {
    expect(elasticAxis([], { hour: 60 })).toBeNull();
  });

  it("draws a block as long as it takes, whatever folds around it", () => {
    const axis = axisOf(
      [
        { start: at(10, 15), end: at(12, 45) },
        { start: at(20, 15), end: at(21) },
      ],
      { hour: 60, gap: 30 },
    );
    expect(axis.y(at(12, 45)) - axis.y(at(10, 15))).toBe(150);
    expect(axis.y(at(21)) - axis.y(at(20, 15))).toBe(45);
  });

  it("folds a long free stretch and names it by the items' own times", () => {
    const axis = axisOf(
      [
        { start: at(10, 15), end: at(12, 45) },
        { start: at(16, 15), end: at(17, 45) },
      ],
      { hour: 60, gap: 30 },
    );
    expect(axis.gaps).toEqual([{ from: at(12, 45), to: at(16, 15), top: 180, height: 30 }]);
    expect(axis.height).toBe(180 + 30 + 120);
  });

  it("keeps a break between two lectures at the scale of the hours", () => {
    const axis = axisOf(
      [
        { start: at(14), end: at(16) },
        { start: at(16, 15), end: at(17, 45) },
      ],
      { hour: 60 },
    );
    expect(axis.gaps).toEqual([]);
    expect(axis.height).toBe(240);
  });

  it("moves through a fold in order, so now stands between the two", () => {
    const axis = axisOf(
      [
        { start: at(8), end: at(10) },
        { start: at(16), end: at(18) },
      ],
      { hour: 60, gap: 30 },
    );
    expect(axis.y(at(13))).toBe(120 + 15);
    expect(axis.y(at(7))).toBe(0);
    expect(axis.y(at(23))).toBe(axis.height);
  });

  it("shares a given height among the hours, within its least and most", () => {
    const spans = [{ start: at(8), end: at(18) }];
    expect(axisOf(spans, { hour: 40, fill: 600, most: 80 }).height).toBe(600);
    expect(axisOf(spans, { hour: 40, fill: 200, most: 80 }).height).toBe(400);
    expect(axisOf(spans, { hour: 40, fill: 2000, most: 80 }).height).toBe(800);
  });
});
