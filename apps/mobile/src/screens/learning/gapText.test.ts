import { cardFace, clozeNumbers } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { numberGaps, plainGaps } from "./gapText";

describe("a Lückentext in the card form", () => {
  it("numbers each gap for the store, one card per gap", () => {
    const stored = numberGaps("Die {{Bilanz}} zeigt die {{Vermögenslage}}.");
    expect(stored).toBe("Die {{c1::Bilanz}} zeigt die {{c2::Vermögenslage}}.");
    expect(clozeNumbers(stored)).toEqual([1, 2]);
    expect(cardFace({ kind: "cloze", front: stored, back: "" }, 2)).toBeTruthy();
  });

  it("keeps the numbers that are there and goes on after them", () => {
    expect(numberGaps("{{c2::a}} und {{b}}")).toBe("{{c2::a}} und {{c3::b}}");
    expect(numberGaps("{{c1::a::Tipp}}")).toBe("{{c1::a::Tipp}}");
  });

  it("leaves what is no gap: an open or empty one, and braces in a formula", () => {
    for (const text of ["{{a", "{{}} b", "$x^{{2}}$ ist positiv", "ohne Lücke"]) expect(numberGaps(text)).toBe(text);
    expect(numberGaps("{{$\\lambda$}} und {{b}}")).toBe("{{c1::$\\lambda$}} und {{c2::b}}");
  });

  it("shows a stored card without numbers only where saving brings the same text back", () => {
    expect(plainGaps("Die {{c1::Bilanz}} zeigt {{c2::viel}}.")).toBe("Die {{Bilanz}} zeigt {{viel}}.");
    // Two gaps on one card, and numbers out of order: only the numbers say so.
    for (const text of ["{{c1::a}} und {{c1::b}}", "{{c2::a}} vor {{c1::b}}"]) expect(plainGaps(text)).toBe(text);
    for (const text of ["{{c1::a}} {{c2::b::Tipp}}", "{{c1::a}} {{b}}", "{{c3::a}}", "$x$ {{c1::$y$}}"])
      expect(numberGaps(plainGaps(text)) === text || plainGaps(text) === text).toBe(true);
  });
});
