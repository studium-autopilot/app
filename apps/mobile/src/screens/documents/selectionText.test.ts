import { describe, expect, it } from "vitest";
import { selectionLine } from "./selectionText";

describe("selectionLine", () => {
  it("counts what is chosen, and asks for a tap on iOS while nothing is", () => {
    expect(selectionLine(3, false)).toBe("3 ausgewählt");
    expect(selectionLine(0, false)).toBe("Unterlagen antippen");
  });

  it("asks to choose them in the Windows app, by mouse or keyboard", () => {
    expect(selectionLine(0, true)).toBe("Unterlagen auswählen");
    expect(selectionLine(2, true)).toBe("2 ausgewählt");
  });
});
