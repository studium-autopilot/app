import { describe, expect, it } from "vitest";
import { allNewTitle, otherNews } from "./newFiles";

describe("the row to a course's new files", () => {
  it('has no "alle" for one', () => {
    expect([1, 2, 28].map(allNewTitle)).toEqual([
      "1 neue Unterlage",
      "Alle 2 neuen Unterlagen",
      "Alle 28 neuen Unterlagen",
    ]);
  });

  it("says what else the badge on the tab counts, and nothing when both agree", () => {
    expect(otherNews(4, 2)).toBe("dazu 2 andere Neuerungen in der Liste");
    expect(otherNews(3, 2)).toBe("dazu 1 andere Neuerung in der Liste");
    expect(otherNews(2, 2)).toBeUndefined();
  });
});
