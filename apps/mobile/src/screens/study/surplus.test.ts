import { describe, expect, it } from "vitest";
import type { EctsSummary } from "@studium-autopilot/core";
import { sumSurplusNotes, surplusNote } from "./surplus";

describe("surplus notes", () => {
  it("says what was passed, what counts and how to choose", () => {
    expect(surplusNote(18, 12)).toBe(
      "18 ECTS bestanden, es zählen höchstens 12 ECTS. Was nicht zählen soll, markierst du als Zusatzleistung.",
    );
    expect(surplusNote(16.5, 15)).toMatch(/^16,5 ECTS bestanden, es zählen höchstens 15 ECTS\./);
  });

  it("names the blocks of a sum past its limit", () => {
    const summary = { sumsOver: [{ blocks: ["a", "b", "c"], done: 96, max: 87 }] } as unknown as EctsSummary;
    const names: Record<string, string> = { a: "Profil", b: "Schwerpunkte", c: "Wahlbereich" };
    expect(sumSurplusNotes(summary, (id) => names[id] ?? id)).toEqual([
      "Profil, Schwerpunkte und Wahlbereich zusammen: 96 ECTS bestanden, es zählen höchstens 87 ECTS. Was nicht zählen soll, markierst du als Zusatzleistung.",
    ]);
  });
});
