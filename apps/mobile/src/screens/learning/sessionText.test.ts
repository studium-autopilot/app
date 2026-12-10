import { describe, expect, it } from "vitest";
import { checkResult, sessionProgress } from "./sessionText";

describe("sessionProgress", () => {
  it("counts the cards, with Üben or Abfragen in front", () => {
    expect(sessionProgress("learn", 0, 16)).toBe("0 / 16");
    expect(sessionProgress("practice", 3, 14)).toBe("Üben · 3 / 14");
    expect(sessionProgress("check", 5, 20)).toBe("Abfragen · 5 / 20");
  });

  it("says Üben alone, without a dangling separator, when nothing is left to learn", () => {
    expect(sessionProgress("practice", 0, 0)).toBe("Üben");
    expect(sessionProgress("learn", 0, 0)).toBe("");
  });
});

describe("checkResult", () => {
  it("says how many were asked and how many went back to Lernen", () => {
    expect(checkResult(20, 3)).toBe("20 Karten abgefragt · 3 vergessen, wieder bei Lernen");
    expect(checkResult(1, 0)).toBe("1 Karte abgefragt · alle gewusst");
  });
});
