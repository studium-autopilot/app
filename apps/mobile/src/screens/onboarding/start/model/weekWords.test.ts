import { publishedCalendar } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { road, TODAY } from "../world/fixtures";
import { weekWords } from "./weekWords";

describe("what is said about a week of the road", () => {
  const words = weekWords(road().weeks, publishedCalendar(), TODAY);

  it("names today, then the lecture weeks by their number", () => {
    expect(words.get(0)).toContain("11. November");
    expect(words.get(1)).toMatch(/^\d+\. Vorlesungswoche, ab 16\. November$/);
  });

  it("says where no lectures are, and why", () => {
    const said = [...words.values()];
    expect(said.some((one) => one.startsWith("Weihnachtspause, ab "))).toBe(true);
    expect(said.some((one) => one.startsWith("vorlesungsfrei, ab "))).toBe(true);
    const exams = road().weeks.map((week) => ({ ...week, kind: "exam" as const }));
    expect(weekWords(exams, publishedCalendar(), TODAY).get(1)).toBe("Prüfungen, ab 16. November");
  });

  it("says when the lectures begin where the road starts with a week to come", () => {
    const today = "2027-03-10";
    expect(weekWords(road({ today }).weeks, publishedCalendar(), today).get(0)).toBe(
      "1. Vorlesungswoche, ab 12. April",
    );
  });
});
