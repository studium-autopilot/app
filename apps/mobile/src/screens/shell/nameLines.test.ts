import { describe, expect, it } from "vitest";
import { nameLines } from "./nameLines";

describe("a name's lines in the ≡ list's estimate", () => {
  it("keeps a name that fits on one line", () => {
    expect(nameLines("Mathe", 168)).toBe(1);
    expect(nameLines("Jahresabschluss", 168)).toBe(1);
  });

  it("wraps a long title at its spaces instead of cutting it with …", () => {
    // 11.11.2026: 1,181 of 1,247 modules have no short name, so the list cut a title like this one on one line with "…".
    const title = "Current Topics in Financial Accounting and Financial Analysis";
    expect(nameLines(title, 168)).toBe(4);
    // The iPhone sheet is as wide as the screen: fewer lines there.
    expect(nameLines(title, 402 - 132)).toBe(3);
  });

  it("counts a word wider than the line over the lines it is hyphenated across", () => {
    expect(nameLines("Organisationsprobleme", 100)).toBe(2);
    expect(nameLines("und Organisationsprobleme", 100)).toBe(3);
  });

  it("grows with the text size", () => {
    expect(nameLines("Kosten- und Leistungsrechnung", 168, 23 / 17)).toBeGreaterThan(nameLines("Kosten- und Leistungsrechnung", 168));
  });
});
