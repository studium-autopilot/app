import { berlinToUtc } from "@studium-autopilot/core";
import type { Meal } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { aboutInRow, allergenText, dayLabel, foldedDayLabel, lineLabel, mealStates, mensaStatus, shownDays, sideText } from "./mensaText";

const meal = (patch: Partial<Meal>): Meal => ({
  line: "Tagesmenü",
  parts: ["Gericht"],
  side: false,
  vegan: false,
  vegetarian: false,
  meats: [],
  allergens: [],
  otherAllergens: [],
  alcohol: false,
  studentPrice: 370,
  ...patch,
});

describe("a meal's words", () => {
  it("says vegan or vegetarian in green, a meat in ink, and both where the meal offers both", () => {
    expect(mealStates(meal({ vegan: true }))).toEqual([{ label: "vegan", tone: "good" }]);
    expect(mealStates(meal({ vegan: true, vegetarian: true }))).toEqual([{ label: "vegetarisch", tone: "good" }]);
    expect(mealStates(meal({ meats: ["pork", "beef"] }))).toEqual([{ label: "Schwein, Rind", tone: "ink" }]);
    expect(mealStates(meal({ meats: ["pork"], vegetarian: true }))).toEqual([
      { label: "Schwein", tone: "ink" },
      { label: "auch vegetarisch", tone: "good" },
    ]);
    expect(mealStates(meal({}))).toEqual([]);
  });

  it("names the allergens, a code it doesn't know as written, and alcohol", () => {
    expect(allergenText(meal({ allergens: ["gluten", "milk"], otherAllergens: ["Xy"], alcohol: true }))).toBe("Allergene: Gluten, Milch, Xy · Alkohol");
    expect(allergenText(meal({}))).toBe("");
  });

  it("drops the diet word from the counter's name and keeps the rest", () => {
    expect(lineLabel(meal({ line: "Tagesmenü vegan" }))).toBe("Tagesmenü");
    expect(lineLabel(meal({ line: "Auswahlgericht veget. 2" }))).toBe("Auswahlgericht 2");
    expect(lineLabel(meal({ line: "[koeri]werk Fleisch" }))).toBe("[koeri]werk Fleisch");
    expect(lineLabel(meal({ line: "Veganes Eck" }))).toBe("Veganes Eck");
  });

  it("writes a side with its price, by weight where the counter sells by weight, and never splits it from its price", () => {
    expect(sideText(meal({ line: "Salat-/ Gemüsebuffet 100g", parts: ["Salatbuffet"], studentPrice: 120 }))).toBe("Salatbuffet\u00a01,20\u00a0€\u00a0je\u00a0100\u00a0g");
    expect(sideText(meal({ line: "Beilagen", parts: ["Beilagenbuffet"], studentPrice: 135 }))).toBe("Beilagenbuffet\u00a01,35\u00a0€");
    // A long item may wrap inside, but its last word keeps the price.
    expect(sideText(meal({ line: "Dessert", parts: ["Schokoladenpudding mit Vanillesoße"], studentPrice: 115 }))).toBe("Schokoladenpudding mit Vanillesoße\u00a01,15\u00a0€");
    expect(sideText(meal({ line: "Dessert SB", parts: ["Frisches Obst"], studentPrice: null }))).toBe("Frisches Obst");
  });
});

describe("the days shown", () => {
  const day = (date: string, meals = [meal({})]) => ({ date, meals });

  it("starts today and says when today has no plan", () => {
    expect(shownDays([day("2026-11-10"), day("2026-11-11"), day("2026-11-12")], "2026-11-11")).toEqual({
      over: null,
      days: [day("2026-11-11"), day("2026-11-12")],
      todayMissing: false,
    });
    expect(shownDays([day("2026-11-16")], "2026-11-14").todayMissing).toBe(true);
    expect(shownDays([], "2026-11-14")).toEqual({ over: null, days: [], todayMissing: false });
  });

  it("sets today apart once its food is over, on every device, and still shows five days to eat at", () => {
    const week = ["2026-11-12", "2026-11-13", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"].map((date) => day(date));
    const shown = shownDays(week, "2026-11-12", true);
    expect(shown.over).toEqual(day("2026-11-12"));
    expect(shown.days.map((d) => d.date)).toEqual(["2026-11-13", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"]);
    expect(shown.todayMissing).toBe(false);
    // A day without today's plan has nothing to set apart; the last day before a break stays the open one.
    expect(shownDays(week.slice(1), "2026-11-12", true)).toMatchObject({ over: null, todayMissing: true });
    expect(shownDays(week.slice(0, 1), "2026-11-12", true)).toEqual({ over: null, days: [day("2026-11-12")], todayMissing: false });
  });

  it("puts the canteen's card into the open row's free cell, and below the page when no day is shown", () => {
    expect(aboutInRow(2, 3)).toBe(true);
    expect(aboutInRow(3, 3)).toBe(false);
    // Without a day there is no row: the card follows the empty state (it was missing on an iPad for Prinz Karl).
    expect(aboutInRow(0, 3)).toBe(false);
  });

  it("names today and tomorrow", () => {
    expect(dayLabel("2026-11-11", "2026-11-11")).toBe("Heute · Mi 11.11.");
    expect(dayLabel("2026-11-12", "2026-11-11")).toBe("Morgen · Do 12.11.");
    expect(dayLabel("2026-11-16", "2026-11-11")).toBe("Mo 16.11.");
  });

  it("reads a folded day with one dish as \"1 Gericht\" (it said \"1 Gerichte\")", () => {
    expect(foldedDayLabel("Sa 21.11.", 1)).toBe("Sa 21.11.: 1 Gericht, öffnen");
    expect(foldedDayLabel("Morgen · Mi 18.11.", 2)).toBe("Morgen · Mi 18.11.: 2 Gerichte, öffnen");
  });
});

describe("the status line", () => {
  const at = berlinToUtc("2026-11-11", 9 * 60 + 12);
  const state = { days: [], skipped: 0, fetchedAt: at, checkedAt: at, problem: null } as const;

  it("says when the plan was fetched, or that it loads", () => {
    expect(mensaStatus(state, false, "2026-11-11")).toEqual({ text: "Aktualisiert 09:12", warn: false });
    expect(mensaStatus(state, true, "2026-11-11")).toEqual({ text: "Lädt …", warn: false });
  });

  it("says why the plan is older, in amber", () => {
    expect(mensaStatus({ ...state, problem: "offline" }, false, "2026-11-12")).toEqual({ text: "Keine Verbindung · Stand gestern, 09:12", warn: true });
    expect(mensaStatus({ ...state, fetchedAt: null, problem: "unrecognised" }, false, "2026-11-11")).toEqual({ text: "Speiseplan nicht lesbar", warn: true });
  });
});
