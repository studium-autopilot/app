import { expect, it, vi } from "vitest";

const on = vi.hoisted(() => ({ reduce: false, reader: null as boolean | null }));
vi.mock("../../../ui", () => ({ useReduceMotion: () => on.reduce }));
vi.mock("../../onboarding/useScreenReader", () => ({ useScreenReader: () => on.reader }));

import { useStill } from "./useStill";

it.each([
  [false, null, false],
  [false, false, false],
  [false, true, true],
  [true, false, true],
])("holds the picture still for Reduce Motion or a screen reader (%s, %s)", (reduce, reader, still) => {
  Object.assign(on, { reduce, reader });
  expect(useStill()).toBe(still);
});
