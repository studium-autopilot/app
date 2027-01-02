import { expect, it } from "vitest";
import { inTheWay } from "./blocks";

/** The ground's x runs over the days, its y from the week's near edge back to its morning. */
const wednesday = { x: 2.5, y: 3.8 };

it("lets a tile make way that stands before the one the camera is close to", () => {
  expect(inTheWay({ x: 2.5, y: 2.2 }, wednesday)).toBe(true);
  expect(inTheWay({ x: 2.75, y: 2.2 }, wednesday)).toBe(true);
});

it("leaves that one, what stands behind it and the days beside it alone", () => {
  expect(inTheWay(wednesday, wednesday)).toBe(false);
  expect(inTheWay({ x: 2.5, y: 5.1 }, wednesday)).toBe(false);
  expect(inTheWay({ x: 1.5, y: 2.2 }, wednesday)).toBe(false);
});
