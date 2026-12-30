import { describe, expect, it } from "vitest";
import { contrast } from "./colour";
import { POSTER } from "./palette";
import { artSize } from "./poster";

describe("the poster's words", () => {
  it("stand on every tone of the field: white 4.5:1, the quiet line at its foot 4.5:1, a quiet title at its top 3:1", () => {
    for (const tone of POSTER.field) expect(contrast(POSTER.text, tone)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(POSTER.muted, POSTER.field[1])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(POSTER.muted, POSTER.field[2])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(POSTER.muted, POSTER.field[0])).toBeGreaterThanOrEqual(3);
  });

  it("the lit rings stand 3:1 on the field", () => {
    for (const ring of POSTER.rings) expect(contrast(ring, POSTER.field[1])).toBeGreaterThanOrEqual(3);
  });
});

it("gives the picture the largest square of its room, and none where that is a smudge", () => {
  expect(artSize({ width: 361.5, height: 420 })).toBe(361);
  expect(artSize({ width: 361, height: 150 })).toBe(150);
  expect(artSize({ width: 361, height: 149.9 })).toBe(0);
});
