import { expect, it } from "vitest";
import { pageFoot } from "./shots";

it("keeps the page's button clear of Android's three buttons", () => {
  expect(pageFoot(48)).toBeGreaterThan(48 + 5);
});

it("lets it reach into the room of a line to swipe on, and on a phone without one", () => {
  expect([0, 16, 24, 34].map(pageFoot)).toEqual([0, 16, 24, 34]);
});
