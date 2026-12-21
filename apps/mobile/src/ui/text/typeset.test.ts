import { describe, expect, it } from "vitest";
import { typeset } from "./typeset";

const SOFT_HYPHEN = "­";
const NO_BREAK_SPACE = " ";

/** Each piece a soft hyphen leaves: where a line may break inside the word. */
const pieces = (word: string) => typeset(word).split(SOFT_HYPHEN);

describe("typeset", () => {
  it.each(["Gleichungssysteme", "Buchungssätze", "persönlichen", "Administration"])(
    "leaves at least three letters on either side of a break in %s",
    (word) => {
      const set = pieces(word);
      expect(set.join("")).toBe(word);
      expect(set[0]?.length).toBeGreaterThanOrEqual(3);
      expect(set[set.length - 1]?.length).toBeGreaterThanOrEqual(3);
    },
  );

  it('drops the breaks too near an end ("Gleichungssyste-me", "Bu-chungssätze", "Ad-ministration") and keeps the others', () => {
    expect(pieces("Gleichungssysteme").join("-")).toBe("Glei-chungs-sys-teme");
    expect(pieces("Buchungssätze").join("-")).toBe("Buchungs-sätze");
    expect(pieces("Administration").join("-")).toBe("Admi-nis-tra-tion");
    expect(pieces("persönlichen").join("-")).toBe("per-sön-li-chen");
  });

  it("keeps a closing short number or letter with its word", () => {
    expect(typeset("Abgabe Übungsblatt 4")).toBe(`Abgabe Übungsblatt${NO_BREAK_SPACE}4`);
    expect(typeset("Problem Set 3")).toBe(`Problem Set${NO_BREAK_SPACE}3`);
    expect(typeset("Übungsblatt 4 · 23:59")).toBe(`Übungsblatt${NO_BREAK_SPACE}4 · 23:59`);
    expect(typeset("Teil B")).toBe(`Teil${NO_BREAK_SPACE}B`);
  });

  it("leaves a short word inside a text free to break", () => {
    expect(typeset("in 5 Tagen")).toBe("in 5 Tagen");
    expect(typeset("Raum 101 frei")).toBe("Raum 101 frei");
    expect(typeset("Mi 18.11. · 23:59")).toBe("Mi 18.11. · 23:59");
    expect(typeset("Faktor 14: Exposé einreichen")).toBe("Faktor 14: Exposé einreichen");
  });

  it("still binds a module code to the word after it", () => {
    expect(typeset("B180 Jahresabschluss")).toContain(`B180${NO_BREAK_SPACE}`);
  });
});
