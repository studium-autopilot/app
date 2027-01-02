import { describe, expect, it } from "vitest";
import { elasticAxis } from "./elasticAxis";

const at = (hours: number, minutes = 0) => hours * 60 + minutes;
const DAY = { start: at(8), end: at(18) };
const labels = (axis: ReturnType<typeof elasticAxis>) => axis.hours.map(({ minute }) => minute / 60);

describe("elasticAxis", () => {
  it("reaches over the whole day for a lone evening date, and folds what is free before it", () => {
    const axis = elasticAxis([{ start: at(18), end: at(19, 30) }], { day: DAY, hour: 60, gap: 30 });
    expect(labels(axis)).toEqual([8, 18, 19, 20]);
    expect(axis.gaps).toEqual([{ from: at(8), to: at(18), top: 0, height: 30 }]);
    expect(axis.shows(at(14, 49))).toBe(true);
    expect(axis.y(at(14, 49))).toBeGreaterThan(0);
    expect(axis.shows(at(7, 59)) || axis.shows(at(20, 1))).toBe(false);
  });

  it("names what is free after the last date up to the day's end", () => {
    const axis = elasticAxis([{ start: at(8, 15), end: at(9, 45) }], { day: DAY, hour: 60, gap: 30 });
    expect(axis.gaps).toEqual([{ from: at(9, 45), to: at(18), top: 120, height: 30 }]);
  });

  it("keeps the day's hours open where they fit the height to fill, and folds only what lies beyond", () => {
    const talk = [{ start: at(20, 15), end: at(21, 45) }];
    const axis = elasticAxis(talk, { day: DAY, hour: 40, fill: 600, most: 80, gap: 24 });
    expect(labels(axis)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22]);
    expect(axis.gaps).toHaveLength(1);
    expect(axis.height).toBeCloseTo(600);
    const low = elasticAxis(talk, { day: DAY, hour: 40, fill: 300, most: 80, gap: 24 });
    expect(labels(low)).toEqual([8, 18, 20, 21, 22]);
  });

  it("draws a day with little on it smaller in a low window, before it folds", () => {
    const axis = elasticAxis([{ start: at(18), end: at(19, 30) }], { day: DAY, hour: 40, fill: 360, most: 80 });
    expect(labels(axis)).toHaveLength(13);
    expect(axis.height).toBeCloseTo(360);
    const full = [
      { start: at(8), end: at(12) },
      { start: at(14), end: at(18) },
    ];
    expect(elasticAxis(full, { day: DAY, hour: 40, fill: 360, most: 80 }).gaps).toHaveLength(1);
  });

  it("shows a free day's hours open, whatever the height", () => {
    for (const fill of [200, 600]) {
      const axis = elasticAxis([], { day: DAY, hour: 40, fill, most: 80 });
      expect(labels(axis)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
      expect(axis.gaps).toEqual([]);
    }
  });

  it("begins before the day's first hour where a date does", () => {
    const axis = elasticAxis([{ start: at(6, 30), end: at(9) }], { day: DAY, hour: 40, fill: 600 });
    expect(labels(axis).slice(0, 3)).toEqual([6, 7, 8]);
  });

  it("draws a block as long as it takes, whatever folds around it", () => {
    const axis = elasticAxis(
      [
        { start: at(10, 15), end: at(12, 45) },
        { start: at(20, 15), end: at(21) },
      ],
      { day: DAY, hour: 60, gap: 30 },
    );
    expect(axis.y(at(12, 45)) - axis.y(at(10, 15))).toBe(150);
    expect(axis.y(at(21)) - axis.y(at(20, 15))).toBe(45);
  });

  it("folds a long free stretch and names it by the items' own times", () => {
    const axis = elasticAxis(
      [
        { start: at(10, 15), end: at(12, 45) },
        { start: at(16, 15), end: at(17, 45) },
      ],
      { day: DAY, hour: 60, gap: 30 },
    );
    expect(axis.gaps[1]).toEqual({ from: at(12, 45), to: at(16, 15), top: 30 + 180, height: 30 });
    expect(axis.height).toBe(30 + 180 + 30 + 120);
  });

  it("keeps a break between two lectures at the scale of the hours", () => {
    const axis = elasticAxis(
      [
        { start: at(14), end: at(16) },
        { start: at(16, 15), end: at(17, 45) },
      ],
      { day: DAY, hour: 60, gap: 30 },
    );
    expect(axis.gaps).toHaveLength(1);
    expect(axis.height).toBe(30 + 240);
  });

  it("moves through a fold in order, so now stands between the two", () => {
    const axis = elasticAxis(
      [
        { start: at(8), end: at(10) },
        { start: at(16), end: at(18) },
      ],
      { day: DAY, hour: 60, gap: 30 },
    );
    expect(axis.y(at(13))).toBe(120 + 15);
    expect(axis.y(at(7))).toBe(0);
    expect(axis.y(at(23))).toBe(axis.height);
  });

  it("shares a given height among the hours, within its least and most", () => {
    const spans = [{ start: at(8), end: at(18) }];
    expect(elasticAxis(spans, { day: DAY, hour: 40, fill: 600, most: 80 }).height).toBe(600);
    expect(elasticAxis(spans, { day: DAY, hour: 40, fill: 200, most: 80 }).height).toBe(400);
    expect(elasticAxis(spans, { day: DAY, hour: 40, fill: 2000, most: 80 }).height).toBe(800);
  });
});
