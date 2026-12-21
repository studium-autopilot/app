import { describe, expect, it } from "vitest";
import { stateBeside } from "./textRoom";
import { textWidth } from "./textWidth";
import { SPACE, TYPE } from "../tokens/theme";

const title = "Mitteilungen";
const state = "Aus";
/** The room the pair takes with the title in the 600 that rows draw it in. */
const needed = (scale = 1) =>
  textWidth(title, "semibold", TYPE.body * scale) + SPACE.s + textWidth(state, "regular", TYPE.body * scale);

describe("stateBeside", () => {
  it("keeps the state beside the title where both fit, and moves it under where they don't", () => {
    expect(stateBeside(title, state, needed(), 1)).toBe(true);
    expect(stateBeside(title, state, needed() - 1, 1)).toBe(false);
  });

  it("measures the title in the row title's 600, not the regular weight", () => {
    const regular = textWidth(title, "regular", TYPE.body) + SPACE.s + textWidth(state, "regular", TYPE.body);
    expect(regular).toBeLessThan(needed());
    expect(stateBeside(title, state, regular, 1)).toBe(false);
  });

  it("grows with the text size up to the cap", () => {
    expect(stateBeside(title, state, needed(), 1.5)).toBe(false);
    expect(stateBeside(title, state, needed(1.5), 1.5)).toBe(true);
    expect(stateBeside(title, state, needed(1.2), 3, 1.2)).toBe(true);
  });
});
