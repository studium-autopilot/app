import { canteenOf, type CanteenOpening, type Meal, type MealDay } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { NO_MENSA_PREFS } from "../../../data/mensaValues";
import type { MensaPrefs } from "../../../state/store";
import { closureAhead, openDays, openingToday, tidyDays, tidyHours } from "./canteenHours";
import { filterText, misfits, sortDay, unknowns } from "./mensaFilter";
import { choiceText, counterOf, dayToShow, lineLabel, mealFacts, mealNames, mealTags } from "./mensaText";

const meal = (fields: Partial<Meal> = {}): Meal => ({
  line: "Tagesmenü",
  parts: ["Gericht"],
  choices: null,
  side: false,
  vegan: false,
  vegetarian: false,
  meats: [],
  allergens: [],
  allergenKinds: [],
  otherAllergens: [],
  alcohol: false,
  additives: [],
  otherAdditives: [],
  labels: [],
  studentPrice: 370,
  guestPrice: 835,
  co2: null,
  ...fields,
});
const prefs = (fields: Partial<MensaPrefs>): MensaPrefs => ({ ...NO_MENSA_PREFS, ...fields });
/** Non-breaking spaces and word joiners as plain text. */
const plain = (text: string | null) => text?.replace(/\u00a0/g, " ").replace(/\u2060/g, "") ?? null;

describe("the filter", () => {
  it("keeps a meal marked vegan by its line but vegetarian by a part out of the vegan ones", () => {
    const contradiction = meal({ line: "Tagesmenü vegan", vegan: true, vegetarian: true });
    expect(misfits(contradiction, prefs({ diet: "vegan" }))).toEqual(["Nicht als vegan gekennzeichnet"]);
    expect(misfits(contradiction, prefs({ diet: "vegetarian" }))).toEqual([]);
  });

  it("counts a buffet that offers both as vegan too", () => {
    const buffet = meal({ vegan: true, vegetarian: true, choices: ["vegetarisch [V]", "vegan [vegan]"] });
    expect(misfits(buffet, prefs({ diet: "vegan" }))).toEqual([]);
  });

  it("says everything a meal contains that the student leaves out", () => {
    const dish = meal({ meats: ["pork"], allergens: ["milk", "gluten"], allergenKinds: ["spelt"], additives: [4] });
    expect(misfits(dish, prefs({ without: ["meat:pork", "allergen:milk", "additive:4", "kind:wheat"] }))).toEqual([
      "Enthält Schwein, Milch, Antioxidationsmittel",
    ]);
  });

  it("takes gluten without its grain for any grain", () => {
    expect(misfits(meal({ allergens: ["gluten"] }), prefs({ without: ["kind:wheat"] }))).toEqual(["Enthält Weizen"]);
  });

  it("takes a sub-code nobody knows for any grain or nut, also beside one it knows", () => {
    const bread = meal({ allergens: ["gluten", "nuts"], allergenKinds: ["wheat", "almond"], otherAllergens: ["Gl-z"] });
    expect(misfits(bread, prefs({ without: ["kind:rye"] }))).toEqual(["Enthält Roggen"]);
    expect(misfits(bread, prefs({ without: ["kind:cashew"] }))).toEqual([]);
    expect(misfits({ ...bread, otherAllergens: ["Nu-z"] }, prefs({ without: ["kind:cashew"] }))).toEqual([
      "Enthält Cashewnüsse",
    ]);
  });

  it("leaves the additives open on a meal without any mark, not on one whose allergens are marked", () => {
    const without = prefs({ without: ["additive:1"] });
    expect(unknowns(meal({ vegan: true }), without)).toEqual(["Zusatzstoffe nicht angegeben"]);
    expect(unknowns(meal({ vegan: true, allergens: ["soy"] }), without)).toEqual([]);
  });

  it("keeps each meal's key when the filter takes an earlier one out, so an open row stays that meal's", () => {
    const [a, b, side] = [meal({ meats: ["pork"] }), meal({ vegan: true }), meal({ vegan: true, side: true })];
    const day: MealDay = { date: "2026-11-09", meals: [a, b, side] };
    const keys = (rows: readonly { key: number }[]) => rows.map((row) => row.key);
    const all = sortDay(day, NO_MENSA_PREFS);
    const vegan = sortDay(day, prefs({ diet: "vegan" }));
    expect([keys(all.mains), keys(all.sides), keys(all.others)]).toEqual([[0, 1], [2], []]);
    expect([keys(vegan.mains), keys(vegan.sides), keys(vegan.others)]).toEqual([[1], [2], [0]]);
  });

  it("never lets a missing mark pass for 'contains none'", () => {
    const unmarked = meal({ parts: ["Hähnchengeschnetzeltes"] });
    expect(unknowns(unmarked, prefs({ without: ["meat:poultry", "allergen:milk"] }))).toEqual([
      "Fleischart nicht angegeben",
      "Allergene nicht angegeben",
    ]);
    expect(
      unknowns(meal({ vegan: true, allergens: ["soy"] }), prefs({ without: ["meat:poultry", "kind:wheat"] })),
    ).toEqual([]);
  });

  it("reads as one line", () => {
    expect(filterText(prefs({ diet: "vegan", without: ["allergen:milk", "kind:wheat"] }))).toBe(
      "Vegan, ohne Milch, Weizen",
    );
    expect(filterText(NO_MENSA_PREFS)).toBe("");
  });
});

describe("a meal's words", () => {
  it("says which choice is meat, and never repeats a word the dish says itself", () => {
    expect(choiceText("Penne mit Bolognese [S/R] oder Tomatensoße [V]")).toBe(
      "Penne mit Bolognese (Schwein, Rind) oder Tomatensoße (vegetarisch)",
    );
    expect(choiceText("Buffet mit vegetarischen [V] und veganen [vegan] Komponenten")).toBe(
      "Buffet mit vegetarischen und veganen Komponenten",
    );
  });

  it("splits the dish from what comes with it", () => {
    expect(mealNames(meal({ parts: ["vegane Bratwurst", "Soße", "Spätzle"] }))).toEqual({
      dish: "Vegane Bratwurst",
      with: "Soße, Spätzle",
    });
  });

  it("writes the counter out and drops one that only repeats the dish", () => {
    expect(lineLabel(meal({ line: "Auswahlgericht veget." }))).toBe("Auswahlgericht");
    expect(lineLabel(meal({ line: "Dessert vorport." }))).toBe("Dessert vorportioniert");
    expect(counterOf(meal({ line: "Salat-/ Gemüsebuffet 100g", parts: ["Salat-/Gemüsebuffet"] }))).toBe("");
    expect(counterOf(meal({ line: "Beilagen SB", parts: ["Beilagenbuffet"] }))).toBe("Beilagen zur Selbstbedienung");
  });

  it("tags the diet, the meats and the choice between them", () => {
    const labels = (fields: Partial<Meal>) => mealTags(meal(fields)).map((tag) => tag.label);
    expect(labels({ vegan: true })).toEqual(["vegan"]);
    expect(labels({ meats: ["beef"], vegetarian: true, alcohol: true })).toEqual([
      "Rind",
      "auch vegetarisch",
      "mit Alkohol",
    ]);
    expect(labels({})).toEqual([]);
  });

  it("lists both prices, the grains, the additives and unknown codes, and names what is missing", () => {
    const facts = mealFacts(
      meal({
        line: "Salatbuffet 100g",
        allergens: ["gluten", "milk"],
        allergenKinds: ["wheat", "oats"],
        otherAllergens: ["Xy"],
        guestPrice: null,
        co2: 310,
      }),
    );
    expect(facts.map((fact) => [fact.label, plain(fact.text)])).toEqual([
      ["Studierende", "3,70 € je 100 g"],
      ["Beschäftigte, Gäste", "nicht angegeben"],
      ["Allergene", "Gluten (Weizen, Hafer), Milch, Xy"],
      ["Zusatzstoffe", "keine angegeben"],
      ["CO₂ pro Portion", "310 g"],
    ]);
  });
});

describe("hours with closures", () => {
  const canteen = canteenOf("wilhelmstrasse")!;
  const opening = (fields: Partial<CanteenOpening>): CanteenOpening => ({
    lines: [],
    closures: [],
    closed: false,
    ...fields,
  });
  const christmas = opening({ closures: [{ start: "2026-12-23", end: "2027-01-06" }] });
  const at = (date: string, minute = 12 * 60) => ({ date, minute });

  it("is closed at noon inside a closure, and says until when and when it opens again", () => {
    const today = openingToday(canteen, at("2026-12-29"), christmas);
    expect(today).toMatchObject({ state: null, closedToday: true });
    expect(plain(today.text)).toBe("Geschlossen bis Mi 06.01., wieder Do 07.01. um 11:15");
    expect(openingToday(canteen, at("2027-01-07"), christmas).state).toBe("now");
  });

  it("doesn't promise the last evening before a closure that it opens tomorrow", () => {
    expect(plain(openingToday(canteen, at("2026-12-22", 15 * 60), christmas).text)).toBe(
      "Geschlossen, wieder Do 07.01. um 11:15",
    );
  });

  it("keeps the weekday alone for a normal weekend", () => {
    expect(plain(openingToday(canteen, at("2026-11-14"), opening({})).text)).toBe("Geschlossen, wieder Mo 11:15–14:00");
  });

  it("announces a closure two weeks ahead, not earlier and not once it runs", () => {
    expect(plain(closureAhead(christmas, "2026-12-09"))).toBe("Geschlossen Mi 23.12. bis Mi 06.01.");
    expect(closureAhead(christmas, "2026-12-08")).toBeNull();
    expect(closureAhead(christmas, "2026-12-23")).toBeNull();
  });

  it("drops the plan's days inside a closure (the feed listed a salad buffet for 4 and 5 January 2027)", () => {
    const days: MealDay[] = ["2027-01-04", "2027-01-05", "2027-01-07", "2027-01-10"].map((date) => ({
      date,
      meals: [meal()],
    }));
    expect(openDays(canteen, days, christmas).map((day) => day.date)).toEqual(["2027-01-07"]);
  });

  it("follows the overview when a canteen closed for now opens again, without inventing hours", () => {
    const prinzKarl = canteenOf("prinz-karl")!;
    expect(openingToday(prinzKarl, at("2026-11-10")).text).toBe("Derzeit geschlossen");
    expect(openingToday(prinzKarl, at("2026-11-10"), opening({}))).toEqual({
      text: "",
      state: null,
      closedToday: false,
    });
  });

  it("says a closure also where it doesn't know the canteen's hours", () => {
    const today = openingToday(canteenOf("prinz-karl")!, at("2026-12-29"), christmas);
    expect({ ...today, text: plain(today.text) }).toEqual({
      text: "Geschlossen bis Mi 06.01.",
      state: null,
      closedToday: true,
    });
  });

  it("shows no day to eat at a canteen the overview calls closed for now", () => {
    const days: MealDay[] = [{ date: "2026-11-10", meals: [meal()] }];
    for (const id of ["wilhelmstrasse", "prinz-karl"] as const) {
      expect(openDays(canteenOf(id)!, days, opening({}))).toHaveLength(1);
      expect(openDays(canteenOf(id)!, days, opening({ closed: true }))).toEqual([]);
    }
  });

  it("sets the overview's lines as the app writes hours, and leaves days alone", () => {
    expect(tidyHours("8.00 Uhr - 18.00 Uhr, Kaffeebar von 10.00 bis 18.00 Uhr geöffnet")).toBe(
      "08:00–18:00, Kaffeebar von 10:00 bis 18:00 geöffnet",
    );
    expect(tidyHours("ab 12.01. wieder geöffnet")).toBe("ab 12.01. wieder geöffnet");
    expect(tidyDays("23.12.26.-06.01.27")).toBe("23.12.26–06.01.27");
    expect(tidyDays("Mo - Do")).toBe("Mo–Do");
  });
});

describe("dayToShow", () => {
  const days: MealDay[] = ["2026-11-09", "2026-11-10"].map((date) => ({ date, meals: [meal()] }));

  it("opens on today, on the next day once today's food is over, and on today again when nothing follows", () => {
    expect(dayToShow(days, "2026-11-09", false, null)?.date).toBe("2026-11-09");
    expect(dayToShow(days, "2026-11-09", true, null)?.date).toBe("2026-11-10");
    expect(dayToShow(days.slice(0, 1), "2026-11-09", true, null)?.date).toBe("2026-11-09");
  });

  it("keeps the day the student picked, unless the canteen has no plan for it", () => {
    expect(dayToShow(days, "2026-11-09", true, "2026-11-09")?.date).toBe("2026-11-09");
    expect(dayToShow(days, "2026-11-09", false, "2026-11-12")?.date).toBe("2026-11-09");
  });
});
