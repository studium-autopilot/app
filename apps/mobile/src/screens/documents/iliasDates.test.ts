import { describe, expect, it } from "vitest";
import { iliasDates } from "./iliasDates";

const TODAY = "2026-11-30";

describe("iliasDates", () => {
  it("writes ILIAS's date the app's way and keeps the time after it", () => {
    expect(iliasDates("Abgabetermin: 2. Dez 2026, 12:00", TODAY)).toBe("Abgabetermin: Mi 02.12., 12:00");
    expect(iliasDates("13. Okt. 2026, 09:05", TODAY)).toBe("Di 13.10., 09:05");
    expect(iliasDates("Verfügbar bis 1. Mrz 2027", TODAY)).toBe("Verfügbar bis Mo 01.03.");
  });

  it("keeps the year outside the current study year", () => {
    expect(iliasDates("Abgabetermin: 4. Mai 2028", TODAY)).toBe("Abgabetermin: 04.05.2028");
    expect(iliasDates("29. Feb 2028", TODAY)).toBe("29.02.2028");
  });

  it("leaves what is no date: ILIAS's relative days, a day a month doesn't have, other numbers", () => {
    expect(iliasDates("Gestern, 11:47", TODAY)).toBe("Gestern, 11:47");
    expect(iliasDates("31. Feb 2027", TODAY)).toBe("31. Feb 2027");
    expect(iliasDates("31. Apr 2027", TODAY)).toBe("31. Apr 2027");
    expect(iliasDates("29. Feb 2027", TODAY)).toBe("29. Feb 2027");
    expect(iliasDates("0. Mai 2027", TODAY)).toBe("0. Mai 2027");
    expect(iliasDates("Freie Plätze: 5", TODAY)).toBe("Freie Plätze: 5");
  });
});
