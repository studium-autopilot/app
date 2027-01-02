import { expect, it } from "vitest";
import { isPress } from "./press";

it("takes a click, a tap and a key press, not a key held down, a move, a scroll or a release", () => {
  expect(isPress({ type: "mouseDown" })).toBe(true);
  expect(isPress({ type: "gestureTap", modifiers: [] })).toBe(true);
  expect(isPress({ type: "rawKeyDown", modifiers: ["control"] })).toBe(true);
  expect(isPress({ type: "rawKeyDown", modifiers: ["isautorepeat"] })).toBe(false);
  for (const type of [
    "mouseUp",
    "mouseMove",
    "mouseWheel",
    "keyUp",
    "char",
    "touchStart",
    "gestureScrollBegin",
  ] as const)
    expect(isPress({ type }), type).toBe(false);
});
