import { describe, expect, it } from "vitest";
import { barBottom, barClear, barHeight, barScale, mayChoose, navForm } from "./navForm";

const at = (width: number, height: number, fontScale = 1) => ({ width, height, fontScale });

describe("navForm", () => {
  it.each([
    ["iPhone", at(393, 852), "bar"],
    ["zoomed iPhone SE", at(320, 568), "bar"],
    ["iPhone on its side", at(874, 402), "tabs"],
    ["iPad mini, portrait", at(744, 1133), "bar"],
    ["iPad mini, landscape", at(1133, 744), "narrow"],
    ['11" iPad, portrait', at(820, 1180), "narrow"],
    ['11" iPad, landscape', at(1194, 834), "narrow"],
    ['12.9" iPad, landscape', at(1366, 1024), "wide"],
    ['13" iPad, portrait', at(1032, 1376), "narrow"],
    ["split view", at(507, 1024), "bar"],
    ["the Windows app's first window", at(1200, 800), "narrow"],
  ])("%s", (_, window, form) => expect(navForm(window, null)).toBe(form));

  it("follows the student's choice where the page beside the wide sidebar stays an iPad's", () => {
    expect(navForm(at(916, 1024), "wide")).toBe("wide");
    expect(navForm(at(1366, 1024), "narrow")).toBe("narrow");
    expect(navForm(at(915, 1024), "wide")).toBe("narrow");
    expect(mayChoose(at(915, 1024))).toBe(false);
  });

  it("is the narrow one at the accessibility text sizes, whatever was chosen", () => {
    expect(navForm(at(1366, 1024, 1.65), "wide")).toBe("narrow");
    expect(mayChoose(at(1366, 1024, 1.65))).toBe(false);
  });
});

describe("the bar", () => {
  it("grows with the text to 1.3 times, less on the narrowest phone, and never shrinks", () => {
    expect([barScale(393, 0.8), barScale(393, 3), barScale(320, 3)]).toEqual([1, 1.3, 1.2]);
    expect([barHeight(1), barHeight(1.3)]).toEqual([58, 68]);
  });

  it("stands clear of the swipe handle on every device, and over Android's three buttons", () => {
    expect([34, 20, 24].map(barBottom)).toEqual([22, 18, 18]);
    expect(barBottom(48)).toBeGreaterThan(48);
  });

  it("ends a page's last row 16 pt over it", () => {
    expect(barClear(34, 1)).toBe(22 + 58 + 16);
    expect(barClear(0, 1)).toBe(12 + 58 + 16);
  });
});
