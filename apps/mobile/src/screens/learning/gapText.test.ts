import { cardFace, clozeNumbers } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { gapName, numberGaps, plainGaps } from "./gapText";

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
    expect(plainGaps("{{c2::a}} vor {{c1::b}}")).toBe("{{a}} vor {{b}}");
    // Two gaps on one card: only the numbers say so.
    expect(plainGaps("{{c1::a}} und {{c1::b}}")).toBe("{{c1::a}} und {{c1::b}}");
    for (const text of [
      "{{c1::a}} {{c2::b::Tipp}}",
      "{{c1::a}} {{b}}",
      "{{c3::a}}",
      "$x$ {{c1::$y$}}",
      "{{c1::a}} {{c2::a}}",
    ])
      expect(numberGaps(plainGaps(text), text) === text || plainGaps(text) === text).toBe(true);
  });

  it("keeps each gap's number when the card is edited: the Lernstand hangs on it", () => {
    const stored = "{{c1::Aktiva}} und {{c2::Passiva}}";
    // A new gap in front, the first one gone, the two swapped, one spelt anew.
    expect(numberGaps("{{Bilanz}}: {{Aktiva}} und {{Passiva}}", stored)).toBe(
      "{{c3::Bilanz}}: {{c1::Aktiva}} und {{c2::Passiva}}",
    );
    expect(numberGaps("Aktiva und {{Passiva}}", stored)).toBe("Aktiva und {{c2::Passiva}}");
    expect(numberGaps("{{Passiva}} und {{Aktiva}}", stored)).toBe("{{c2::Passiva}} und {{c1::Aktiva}}");
    expect(numberGaps("{{Aktivseite}} und {{Passiva}}", stored)).toBe("{{c1::Aktivseite}} und {{c2::Passiva}}");
    expect(numberGaps("{{Passiva}} und {{Kapital}}", stored)).toBe("{{c2::Passiva}} und {{c3::Kapital}}");
  });

  it("keeps the numbers of two gaps with the same word when one of them is edited", () => {
    const stored = "{{c1::a}} {{c2::a}}";
    expect(numberGaps("{{b}} {{a}}", stored)).toBe("{{c1::b}} {{c2::a}}");
    expect(numberGaps("{{a}} {{b}}", stored)).toBe("{{c1::a}} {{c2::b}}");
    expect(numberGaps("{{b}} {{a}} {{a}}", stored)).toBe("{{c3::b}} {{c1::a}} {{c2::a}}");
  });

  it("names a gap by its words, not by a number the form doesn't show", () => {
    const edited = "{{c3::Bilanz}}: {{c1::Aktiva}} und {{c2::Passiva::Tipp}}, {{c1::Vermögen}}";
    expect([1, 2, 3].map((n) => gapName(edited, n))).toEqual([
      "Lücke „Aktiva, Vermögen“",
      "Lücke „Passiva“",
      "Lücke „Bilanz“",
    ]);
  });

  it("never gives a new gap the number of a gap inside another one", () => {
    const stored = "{{c1::x{{a}} und {{c2::b}}}} {{c1::again}}";
    expect(clozeNumbers(stored)).toContain(2);
    expect(numberGaps(`${plainGaps(stored)} {{z}}`, stored)).toContain("{{c3::z}}");
  });

  it("takes a dollar sign for money, not for a formula", () => {
    expect(numberGaps("Der {{Preis}} liegt bei 5 $, die {{Menge}} bei 10 $.")).toBe(
      "Der {{c1::Preis}} liegt bei 5 $, die {{c2::Menge}} bei 10 $.",
    );
  });

  it("keeps a formula with nested braces whole in its gap", () => {
    const stored = numberGaps("Es gilt {{$e^{x_{1}}$}} und {{b}}.");
    expect(stored).toBe("Es gilt {{c1::$e^{x_{1}}$}} und {{c2::b}}.");
    expect(plainGaps(stored)).toBe("Es gilt {{$e^{x_{1}}$}} und {{b}}.");
    expect(gapName(stored, 1)).toBe("Lücke „$e^{x_{1}}$“");
    expect(gapName(stored, 2)).toBe("Lücke „b“");
  });
});
