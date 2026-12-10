import { canteenOf, type Meal } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { openDays, openingToday, servingOver, weeklyOpening } from "./canteenHours";

/** The text as read: no-break spaces and word joiners keep a line together on screen. */
const plain = (text: string) => text.replace(/\u00a0/g, " ").replace(/\u2060/g, "");
const THURSDAY = (minute: number) => ({ date: "2026-11-12", minute });
const SATURDAY = (minute: number) => ({ date: "2026-11-14", minute });
const mensa = canteenOf("morgenstelle")!;

describe("a canteen's hours today", () => {
  it("says when it opens before it does, and how long it is open while it is (\"Geöffnet 11:30–14:00\" at 01:42 read as open now)", () => {
    expect(openingToday(mensa, THURSDAY(9 * 60))).toMatchObject({ state: "today" });
    expect(plain(openingToday(mensa, THURSDAY(9 * 60)).text)).toBe("Öffnet um 11:30, schließt um 14:00");
    expect(plain(openingToday(mensa, THURSDAY(1 * 60 + 42)).text)).toBe("Öffnet um 11:30, schließt um 14:00");
    expect(openingToday(mensa, THURSDAY(12 * 60))).toMatchObject({ state: "now" });
    expect(plain(openingToday(mensa, THURSDAY(12 * 60)).text)).toBe("Geöffnet bis 14:00");
    expect(openingToday(mensa, THURSDAY(15 * 60)).state).toBeNull();
  });

  it("names the next opening once it has closed today, not today's hours (\"Geöffnet 11:30–14:00\" at 18:57 read as open)", () => {
    expect(openingToday(mensa, THURSDAY(18 * 60 + 57))).toMatchObject({ state: null, closedToday: true });
    expect(plain(openingToday(mensa, THURSDAY(18 * 60 + 57)).text)).toBe("Geschlossen, wieder Fr 11:30–14:00");
    expect(plain(openingToday(mensa, { date: "2026-11-13", minute: 14 * 60 }).text)).toBe("Geschlossen, wieder Mo 11:30–14:00");
    expect(plain(openingToday(mensa, THURSDAY(13 * 60 + 59)).text)).toBe("Geöffnet bis 14:00");
  });

  it("names the next day it opens on a day it is closed, and says when it is closed for now", () => {
    expect(openingToday(mensa, SATURDAY(12 * 60))).toMatchObject({ closedToday: true });
    expect(plain(openingToday(mensa, SATURDAY(12 * 60)).text)).toBe("Geschlossen, wieder Mo 11:30–14:00");
    expect(openingToday(canteenOf("prinz-karl")!, THURSDAY(12 * 60))).toEqual({ text: "Derzeit geschlossen", state: null, closedToday: true });
  });

  it("adds a cafeteria's warm meals, and ends today's food when they end", () => {
    const cafeteria = canteenOf("cafeteria-morgenstelle")!;
    expect(plain(openingToday(cafeteria, THURSDAY(9 * 60)).text)).toBe("Geöffnet bis 17:00 · Essen 11:00–14:30");
    expect(plain(openingToday(cafeteria, THURSDAY(7 * 60)).text)).toBe("Öffnet um 08:00, schließt um 17:00 · Essen 11:00–14:30");
    expect(servingOver(cafeteria, THURSDAY(15 * 60))).toBe(true);
    expect(servingOver(cafeteria, THURSDAY(14 * 60))).toBe(false);
    expect(plain(weeklyOpening(cafeteria))).toBe("Mo–Do 08:00–17:00 · Fr 08:00–16:00 · Essen 11:00–14:30");
  });

  it("gives the card's meal hours per day where they differ (review r2: \"Sa 10:00–15:00 · Essen bis 16:00\")", () => {
    expect(plain(weeklyOpening(canteenOf("cafeteria-wilhelmstrasse")!))).toBe("Mo–Do 08:00–18:00 · Fr 08:00–17:00 · Sa 10:00–15:00 · Mo–Fr Essen bis 16:00");
    // The days with meals of their own, each group by its days.
    const split = { ...canteenOf("cafeteria-wilhelmstrasse")!, meals: { start: 11 * 60, end: 16 * 60 } };
    expect(plain(weeklyOpening(split))).toBe("Mo–Do 08:00–18:00 · Fr 08:00–17:00 · Sa 10:00–15:00 · Mo–Fr Essen 11:00–16:00 · Sa Essen 11:00–15:00");
  });

  it("never has the warm meals end after closing (Wilhelmstraße on Saturday: \"Geöffnet bis 15:00 · Essen bis 16:00\")", () => {
    const cafeteria = canteenOf("cafeteria-wilhelmstrasse")!;
    expect(plain(openingToday(cafeteria, THURSDAY(9 * 60)).text)).toBe("Geöffnet bis 18:00 · Essen bis 16:00");
    expect(plain(openingToday(cafeteria, SATURDAY(9 * 60)).text)).toBe("Öffnet um 10:00, schließt um 15:00");
    expect(plain(openingToday(cafeteria, SATURDAY(12 * 60)).text)).toBe("Geöffnet bis 15:00");
    expect(servingOver(cafeteria, SATURDAY(15 * 60 + 30))).toBe(true);
    expect(servingOver(cafeteria, THURSDAY(15 * 60 + 30))).toBe(false);
    // Meals that start later and run to closing keep their start.
    const late = { ...cafeteria, meals: { start: 11 * 60, end: 16 * 60 } };
    expect(plain(openingToday(late, SATURDAY(12 * 60)).text)).toBe("Geöffnet bis 15:00 · Essen 11:00–15:00");
  });

  it("has no warm meals on a day it closes before they start (review r2: \"Essen 16:00–15:00\")", () => {
    const cafeteria = canteenOf("cafeteria-wilhelmstrasse")!;
    for (const start of [15 * 60, 16 * 60]) {
      const evening = { ...cafeteria, meals: { start, end: 17 * 60 } };
      expect(plain(openingToday(evening, SATURDAY(12 * 60)).text)).toBe("Geöffnet bis 15:00");
      expect(servingOver(evening, SATURDAY(14 * 60))).toBe(false);
      expect(servingOver(evening, SATURDAY(15 * 60))).toBe(true);
      expect(plain(openingToday(evening, THURSDAY(12 * 60)).text)).toBe(`Geöffnet bis 18:00 · Essen ${start / 60}:00–17:00`);
    }
  });

  it("says only when it opens, then only that it is open, where today's hours have no end", () => {
    const noEnd = { ...mensa, hours: [{ weekday: 4, start: 11 * 60 }] };
    expect(plain(openingToday(noEnd, THURSDAY(9 * 60)).text)).toBe("Öffnet um 11:00");
    expect(openingToday(noEnd, THURSDAY(23 * 60))).toMatchObject({ text: "Geöffnet", state: "now" });
  });

  it("is never over on a day without food", () => {
    expect(servingOver(mensa, SATURDAY(20 * 60))).toBe(false);
    expect(servingOver(mensa, THURSDAY(14 * 60))).toBe(true);
  });
});

describe("the plan's days a canteen opens on", () => {
  const pommes: Meal = {
    line: "Angebot des Tages", parts: ["Steakhouse Pommes"], side: false, vegan: true, vegetarian: false, meats: [], allergens: [], otherAllergens: [], alcohol: false, studentPrice: 195,
  };
  const day = (date: string) => ({ date, meals: [pommes] });

  it("leaves out a day it is closed by its hours (review r2: feed 715 lists \"Steakhouse Pommes\" every Sunday)", () => {
    const week = [day("2026-11-14"), day("2026-11-15"), day("2026-11-16")];
    expect(openDays(canteenOf("cafeteria-wilhelmstrasse")!, week).map((d) => d.date)).toEqual(["2026-11-14", "2026-11-16"]);
    expect(openDays(mensa, week).map((d) => d.date)).toEqual(["2026-11-16"]);
  });

  it("keeps every day of a canteen without hours: Prinz Karl's plan shows once it reopens", () => {
    expect(openDays(canteenOf("prinz-karl")!, [day("2026-11-15")]).map((d) => d.date)).toEqual(["2026-11-15"]);
  });
});
