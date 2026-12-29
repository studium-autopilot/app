/**
 * The student's filter over a day's meals, as the Studierendenwerk's page has it: only vegetarian or vegan meals, and none with a
 * meat, an allergen or an additive they leave out. A meal it leaves out is never hidden, it moves to a group of its own with the
 * reason: the marks are the kitchen's and can be wrong or missing. Where a meal carries no mark of the kind the student asks
 * about, the page says so instead of letting silence pass for "contains none" (the feed lists a "Hähnchengeschnetzeltes" without [G]).
 */
import { ALLERGEN_KINDS, allergenGroup, type AllergenKind, type Meal, type MealDay } from "@studium-autopilot/uni";
import type { MealCode, MensaPrefs } from "../../../state/store";
import { codeWord } from "./codeWords";

/** What the meal offers: a contradiction ("Tagesmenü vegan" with a part marked [V]) counts as vegetarian, a choice as both. */
export function dietOf(meal: Meal): { vegan: boolean; vegetarian: boolean } {
  const vegan = meal.vegan && (!meal.vegetarian || meal.choices !== null);
  return { vegan, vegetarian: meal.vegan || meal.vegetarian };
}

/**
 * Everything the meal's marks say it contains. "Gluten" without its grain may be any of them, "Schalenfrüchte" any nut; so may a
 * sub-code the app doesn't know, also beside a grain it knows ("Gl-a", "Gl-z").
 */
export function codesOf(meal: Meal): ReadonlySet<MealCode> {
  const kinds = (Object.keys(ALLERGEN_KINDS) as AllergenKind[]).filter((kind) => {
    const group = ALLERGEN_KINDS[kind];
    if (!meal.allergens.includes(group)) return false;
    const named = meal.allergenKinds.some((other) => ALLERGEN_KINDS[other] === group);
    const unknown = meal.otherAllergens.some((code) => allergenGroup(code) === group);
    return meal.allergenKinds.includes(kind) || !named || unknown;
  });
  return new Set<MealCode>([
    ...meal.meats.map((meat) => `meat:${meat}` as const),
    ...meal.allergens.map((allergen) => `allergen:${allergen}` as const),
    ...kinds.map((kind) => `kind:${kind}` as const),
    ...meal.additives.map((additive) => `additive:${additive}` as const),
    ...(meal.alcohol ? (["alcohol"] as const) : []),
  ]);
}

/** Why the meal doesn't fit, "Nicht vegan · Enthält Milch, Gluten"'s parts; none when it fits. */
export function misfits(meal: Meal, prefs: MensaPrefs): string[] {
  const diet = dietOf(meal);
  const wrongDiet =
    prefs.diet === "vegan" && !diet.vegan
      ? "Nicht als vegan gekennzeichnet"
      : prefs.diet === "vegetarian" && !diet.vegetarian
        ? "Nicht als vegetarisch gekennzeichnet"
        : null;
  const codes = codesOf(meal);
  const found = [...new Set(prefs.without.filter((code) => codes.has(code)).map(codeWord))];
  return [...(wrongDiet ? [wrongDiet] : []), ...(found.length ? [`Enthält ${found.join(", ")}`] : [])];
}

/**
 * What the feed leaves open of what the student asked about, on a meal that otherwise fits. No additive beside marked allergens
 * means none (half of the feed's meals): only a meal without any mark ("Steakhouse Pommes") leaves its additives open.
 */
export function unknowns(meal: Meal, prefs: MensaPrefs): string[] {
  const asks = (kind: string) => prefs.without.some((code) => code.startsWith(kind));
  const noMeat = !meal.meats.length && !dietOf(meal).vegetarian;
  const noAllergens = !meal.allergens.length && !meal.otherAllergens.length;
  const noMarks = noAllergens && !meal.additives.length && !meal.otherAdditives.length;
  return [
    ...(asks("meat:") && noMeat ? ["Fleischart nicht angegeben"] : []),
    ...((asks("allergen:") || asks("kind:")) && noAllergens ? ["Allergene nicht angegeben"] : []),
    ...(asks("additive:") && noMarks ? ["Zusatzstoffe nicht angegeben"] : []),
  ];
}

export interface DayRow {
  /** The meal's place in the day's plan: a row that is open stays the same meal's when the filter takes one before it away. */
  key: number;
  meal: Meal;
}

/** The day's meals that fit, what goes with them, and what the filter leaves out. */
export function sortDay(day: MealDay, prefs: MensaPrefs): Record<"mains" | "sides" | "others", DayRow[]> {
  const rows = day.meals.map((meal, key) => ({ key, meal, fits: misfits(meal, prefs).length === 0 }));
  const pick = (wanted: (row: (typeof rows)[number]) => boolean) =>
    rows.filter(wanted).map(({ key, meal }) => ({ key, meal }));
  return {
    mains: pick((row) => row.fits && !row.meal.side),
    sides: pick((row) => row.fits && row.meal.side),
    others: pick((row) => !row.fits),
  };
}

export function filters(prefs: MensaPrefs): boolean {
  return prefs.diet !== "all" || prefs.without.length > 0;
}

/** "Vegan, ohne Milch, Weizen": the filter in one line; "" without one. */
export function filterText(prefs: MensaPrefs): string {
  const diet = prefs.diet === "vegan" ? "Vegan" : prefs.diet === "vegetarian" ? "Vegetarisch" : "";
  const without = [...new Set(prefs.without.map(codeWord))].join(", ");
  if (!without) return diet;
  return diet ? `${diet}, ohne ${without}` : `Ohne ${without}`;
}
