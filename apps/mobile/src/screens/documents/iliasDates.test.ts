import { describe, expect, it } from "vitest";
import { dueSoon, iliasDates } from "./iliasDates";

const today = "2026-11-30";

describe("iliasDates", () => {
  it("writes ILIAS's dates the app's way", () => {
    expect(iliasDates("Abgabetermin: 2. Dez 2026, 12:00", today)).toBe("Abgabetermin: Mi 02.12., 12:00");
  });
});

describe("dueSoon", () => {
  it("is true for a deadline from today to a week ahead", () => {
    expect(dueSoon("2026-11-30", today)).toBe(true);
    expect(dueSoon("2026-12-07", today)).toBe(true);
  });

  it("is false later, past, or without a deadline", () => {
    expect(dueSoon("2026-12-08", today)).toBe(false);
    expect(dueSoon("2026-11-29", today)).toBe(false);
    expect(dueSoon(null, today)).toBe(false);
  });
});
