import { describe, expect, it } from "vitest";
import { groupsInHead } from "./weekHead";

/** The inner width of the card on an iPhone 393 pt wide and on the narrowest, 320 pt. */
const PHONE = 393 - 32 - 24;
const NARROW = 320 - 32 - 24;
const head = (over: Partial<Parameters<typeof groupsInHead>[0]> = {}) =>
  groupsInHead({ label: "Woche", words: "Übungsgruppe wählen (3)", away: false, room: PHONE, scale: () => 1, ...over });

describe("groupsInHead", () => {
  it("keeps the button beside the week's label on an iPhone", () => {
    expect(head()).toBe(true);
  });

  it("gives it a line of its own where it would push ‹ › out of the card", () => {
    expect(head({ label: "KW 48", away: true })).toBe(false);
    expect(head({ room: NARROW, label: "Nächste Woche" })).toBe(false);
    expect(head({ scale: () => 2 })).toBe(false);
  });
});
