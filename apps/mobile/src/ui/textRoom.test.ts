import { describe, expect, it } from "vitest";
import { grownWidth, stateBeside } from "./textRoom";
import { textWidth } from "./textWidth";

/** Dynamic Type's scale of body text at the largest normal size (17 → 23 pt), as iOS reports it. */
const XXXL = 23 / 17;

describe("grownWidth", () => {
  it("keeps the default size's width at and below the default text size", () => {
    expect(grownWidth(44, 1)).toBe(44);
    expect(grownWidth(44, 0.82)).toBe(44);
  });

  it("grows with the label text, so a date block holds '18.11.' whole at the largest normal size (17.11.: '18.1' over '1.')", () => {
    const label = 11 * XXXL;
    expect(grownWidth(44, XXXL)).toBeGreaterThanOrEqual(Math.ceil(textWidth("18.11.", "semibold", label)));
    expect(grownWidth(60, XXXL)).toBeGreaterThanOrEqual(Math.ceil(textWidth("18.11.", "semibold", 16 * XXXL)));
  });

  it("stops where the labels stop growing", () => {
    expect(grownWidth(44, 3)).toBe(Math.ceil(44 * 1.6));
  });
});

describe("stateBeside", () => {
  // Einstellungen on a 393 pt iPhone: the title's line less the round symbol, the margins and the chevron.
  const room = 292;

  it("keeps every state of Einstellungen on its title's line at the default text size", () => {
    expect(stateBeside("Quellen und Interessen", "4 Gruppen", room, 1)).toBe(true);
    expect(stateBeside("Studienbeginn", "WS 2025/26", room, 1)).toBe(true);
    // A 375 pt iPhone has 18 pt less.
    expect(stateBeside("Quellen und Interessen", "4 Gruppen", room - 18, 1)).toBe(true);
  });

  it("moves a state under its title at the largest normal size where the two don't fit ('WS' over '2025/26', 17.11.)", () => {
    expect(stateBeside("Studienbeginn", "WS 2025/26", room, XXXL)).toBe(false);
    expect(stateBeside("Unterlagen", "Auf meinem iPhone", room, XXXL)).toBe(false);
    expect(stateBeside("Quellen und Interessen", "4 Gruppen", room, XXXL)).toBe(false);
    // Short states still fit beside.
    expect(stateBeside("Zielnote", "2,0", room, XXXL)).toBe(true);
    expect(stateBeside("Uni-Login", "Verbunden", room, XXXL)).toBe(true);
  });

  it("counts SwiftUI's uncapped text at the largest accessibility size, where a capped estimate kept these beside (review 17.11.)", () => {
    // Body text at 53 pt: a 2× cap estimated "Status · Bestanden" at 281 of 316 pt, and the choice wrapped at the right.
    const largest = 3.1;
    const sheet = 316;
    expect(stateBeside("Status", "Bestanden", sheet, largest)).toBe(true);
    expect(stateBeside("Status", "Bestanden", sheet, largest, Infinity)).toBe(false);
    expect(stateBeside("Versuch", "1. Versuch", sheet, largest, Infinity)).toBe(false);
    expect(stateBeside("Mittwoch", "2 Std.", sheet, largest, Infinity)).toBe(false);
    // At the default size the uncapped estimate is the capped one.
    expect(stateBeside("Status", "Bestanden", sheet, 1, Infinity)).toBe(stateBeside("Status", "Bestanden", sheet, 1));
  });
});
