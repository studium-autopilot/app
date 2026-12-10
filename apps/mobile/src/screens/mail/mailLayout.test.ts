import { describe, expect, it } from "vitest";
import { mailTextColumn } from "./mailLayout";

describe("mailTextColumn", () => {
  it("sets the text in about 85 characters beside the head and attachments on a large iPad, in both orientations", () => {
    expect(mailTextColumn(1336, 24, 1)).toBe(680);
    expect(mailTextColumn(992, 24, 1)).toBe(680);
  });

  it("keeps one column where the column beside would get too narrow, and on a phone", () => {
    expect(mailTextColumn(794, 24, 1)).toBeNull();
    expect(mailTextColumn(386, 16, 1)).toBeNull();
  });

  it("widens the measure with the text size and gives up the side column when it no longer fits", () => {
    expect(mailTextColumn(1336, 24, 1.35)).toBe(918);
    expect(mailTextColumn(1336, 24, 1.65)).toBeNull();
  });
});
