import { describe, expect, it } from "vitest";
import { displayWidth, textWidth } from "./textWidth";

describe("textWidth", () => {
  it("counts an i as narrower than an m, and semibold a little wider", () => {
    expect(textWidth("iiii")).toBeLessThan(textWidth("mm"));
    expect(textWidth("Mikro II", "semibold", 13)).toBeGreaterThan(textWidth("Mikro II", "regular", 13));
  });
});

describe("displayWidth", () => {
  it("comes within 1 % short and 3 % wide of Vollkorn as measured", () => {
    // Measured in Chromium from the app's font file at 100 px (22.11.), in em.
    const measured: ReadonlyArray<readonly [string, number]> = [
      ["Gute Nacht, Alexandra", 10.141],
      ["Guten Morgen, Alexandra", 11.63],
      ["Guten Abend, Philip", 9.109],
      ["Guten Morgen,", 6.746],
      ["Anna-Lena", 5.019],
      ["Maximilian", 5.275],
      // First names: "Åsa" was 6 % short while "Å" counted as an average letter, "Johanna" 2 % with "J" as narrow as an "i"
      // (review 22.11.). An accented letter is as wide as its letter; "Ø", "Æ", "Ł" are their own.
      ["Åsa", 1.656],
      ["Ångström", 4.522],
      ["Øystein", 3.485],
      ["Ævar", 2.407],
      ["Łukasz", 3.168],
      ["Siobhán", 3.697],
      ["Şükrü", 2.709],
      ["Nguyễn", 3.443],
      ["Johanna", 3.744],
      ["Katharina", 4.553],
      ["Hans", 2.327],
      ["Gwendolyn", 5.175],
    ];
    for (const [text, em] of measured) {
      expect(displayWidth(text, 28), text).toBeGreaterThanOrEqual(em * 28 * 0.99);
      expect(displayWidth(text, 28), text).toBeLessThanOrEqual(em * 28 * 1.03);
    }
  });
});
