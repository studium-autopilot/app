import { describe, expect, it } from "vitest";
import { roomSideBySide } from "./sideBySide";

describe("roomSideBySide", () => {
  it("gives the module page two columns on an iPad in landscape at the standard text size", () => {
    expect(roomSideBySide(1366, 1)).toBe(true);
    expect(roomSideBySide(1194, 1)).toBe(true);
    expect(roomSideBySide(1180, 1)).toBe(true);
  });

  it("keeps one column where the fit sweep broke words in the right column", () => {
    // "Vorlesung_4_Kerndichten_und_Hist|ogramme" up to 1176 pt at the standard size.
    expect(roomSideBySide(1176, 1)).toBe(false);
    expect(roomSideBySide(1024, 1)).toBe(false);
    // At 1.35 in every iPad window, also the widest.
    expect(roomSideBySide(1366, 1.35)).toBe(false);
    expect(roomSideBySide(1168, 1.35)).toBe(false);
  });

  it("doesn't count a text size under the standard one as room", () => {
    expect(roomSideBySide(1100, 0.85)).toBe(false);
  });
});
