import { describe, expect, it } from "vitest";
import { mailListWidth, mayStandSideBySide } from "./mailLayout";

describe("list and mail side by side", () => {
  it("fits beside the sidebar in both directions of an iPad, and on the whole window without it", () => {
    expect(mailListWidth(372 + 788, 1)).toBe(372);
    expect(mailListWidth(300 + 444, 1)).toBe(300);
    expect(mailListWidth(820, 1)).toBe(300);
    expect(mailListWidth(1366, 1)).toBe(400);
  });

  it("keeps one column in a narrow window, with too large a text for two, and on a phone also when turned", () => {
    expect(mailListWidth(700, 1)).toBeNull();
    expect(mailListWidth(820, 1.35)).toBeNull();
    expect(mailListWidth(1366, 1.35)).toBe(438);
    expect(mailListWidth(1366, 3.12)).toBeNull();
    expect(mayStandSideBySide({ width: 874, height: 402 }, false)).toBe(false);
    expect(mayStandSideBySide({ width: 820, height: 1180 }, false)).toBe(true);
    expect(mayStandSideBySide({ width: 1200, height: 500 }, true)).toBe(true);
  });
});
