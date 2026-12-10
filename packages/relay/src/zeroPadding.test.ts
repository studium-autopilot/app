import { describe, expect, it } from "vitest";
import { withoutZeroPadding } from "./zeroPadding";

describe("zero padding of labels and names", () => {
  it("gives back the text before the first zero when only zeros follow and the length is exact", () => {
    expect(withoutZeroPadding(Uint8Array.of(1, 2, 0, 0), 4)).toEqual(Uint8Array.of(1, 2));
    expect(withoutZeroPadding(Uint8Array.of(1, 2, 3, 4), 4)).toEqual(Uint8Array.of(1, 2, 3, 4));
  });

  it("refuses another length, an empty text and anything but zeros after the first zero", () => {
    for (const [padded, length] of [
      [Uint8Array.of(1, 0, 0), 4],
      [Uint8Array.of(1, 0, 0, 0, 0), 4],
      [Uint8Array.of(0, 0, 0, 0), 4],
      [Uint8Array.of(1, 0, 2, 0), 4],
      [Uint8Array.of(1, 0, 0, 7), 4],
    ] as const) {
      expect(withoutZeroPadding(padded, length), `${padded}`).toBeNull();
    }
  });
});
