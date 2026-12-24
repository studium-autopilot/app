import { describe, expect, it } from "vitest";
import { textWidth } from "../text/textWidth";
import { typeset } from "../text/typeset";
import { cellText } from "./cellText";

const drawn = (text: string, width: number) => typeset(cellText(text, width)).replace(/\u2060/g, "");
const SOFT_HYPHEN = "\u00ad";

describe("a name in the plan's narrow cell", () => {
  it('leaves iOS no word to break: none holds a soft hyphen ("Datenanal-yse", "bere-ich" on an English iPad)', () => {
    for (const name of ["Explorative Datenanalyse", "Profilbildungsbereich VWL / Profilbildungsbereich BWL"])
      for (const width of [60, 90, 130, 170, 400]) expect(drawn(name, width)).not.toContain(SOFT_HYPHEN);
  });

  it("moves a word that fits the cell to the next line whole", () => {
    expect(drawn("Explorative Datenanalyse", 100)).toBe("Explorative Datenanalyse");
  });

  it("sets a wider word in German pieces that fit", () => {
    const [first = "", second = ""] = drawn("Profilbildungsbereich BWL", 100).split("\n");
    expect([first, second]).toEqual(["Profilbildungs-", "bereich BWL"]);
    expect(textWidth(first)).toBeLessThanOrEqual(100);
  });

  it("sets the short end of a name on a line of its own where it doesn't fit beside its word", () => {
    expect(drawn("Microeconomics II", textWidth("Microeconomics II"))).toBe("Microeconomics\nII");
    expect(drawn("Microeconomics II", 200)).toBe("Microeconomics\u00a0II");
  });
});
