import { describe, expect, it } from "vitest";
import { shortState } from "./shortState";

describe("shortState", () => {
  it("keeps the whole words where they fit, else says the same shorter", () => {
    expect(shortState("inoffiziell: ab 14:30", () => true)).toBe("inoffiziell: ab 14:30");
    expect(shortState("inoffiziell: ab 14:30", () => false)).toBe("inoff.: ab 14:30");
    expect(shortState("Raum und Zeit geändert", () => false)).toBe("Raum und Zeit neu");
    expect(shortState("fällt aus", () => false)).toBe("fällt aus");
  });
});
