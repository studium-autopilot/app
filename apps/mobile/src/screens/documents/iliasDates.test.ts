import { describe, expect, it } from "vitest";
import { dueSoon, iliasDates } from "./iliasDates";

const today = "2026-11-30";

describe("iliasDates", () => {
  it("writes ILIAS's dates the app's way", () => {
    expect(iliasDates("Abgabetermin: 2. Dez 2026, 12:00", today)).toBe("Abgabetermin: Mi 02.12., 12:00");
  });
});

describe("dueSoon", () => {
  it("is true for a submission deadline from today to a week ahead", () => {
    expect(dueSoon(["Abgabetermin: 30. Nov 2026, 23:59"], today)).toBe(true);
    expect(dueSoon(["Abgabetermin: 7. Dez 2026, 12:00"], today)).toBe(true);
  });

  it("is false later, past, or for another property's date", () => {
    expect(dueSoon(["Abgabetermin: 8. Dez 2026, 12:00"], today)).toBe(false);
    expect(dueSoon(["Abgabetermin: 29. Nov 2026, 12:00"], today)).toBe(false);
    expect(dueSoon(["Verfügbarkeit: 2. Dez 2026"], today)).toBe(false);
  });
});
