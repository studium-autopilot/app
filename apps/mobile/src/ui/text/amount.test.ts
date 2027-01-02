import { describe, expect, it } from "vitest";
import { amount, completeText, moduleAmount, unitName } from "./amount";
import { ects } from "./format";

describe("amount", () => {
  it("says ECTS exactly as before", () => {
    for (const value of [0, 1, 4.5, 6, 180]) {
      expect(amount(value, "ects")).toBe(ects(value));
      expect(moduleAmount(value, "ects")).toBe(ects(value));
    }
    expect([unitName("ects"), completeText("ects")]).toEqual(["ECTS", "alle ECTS erreicht"]);
  });

  it("counts Leistungen for a Staatsexamen, a lecture as none", () => {
    expect([0, 1, 4, 26].map((value) => amount(value, "proof"))).toEqual([
      "keine Leistung",
      "1 Leistung",
      "4 Leistungen",
      "26 Leistungen",
    ]);
    expect(moduleAmount(0, "proof")).toBeNull();
    expect([unitName("proof", 1), unitName("proof", 4), unitName("ects", 1)]).toEqual([
      "Leistung",
      "Leistungen",
      "ECTS",
    ]);
  });
});
