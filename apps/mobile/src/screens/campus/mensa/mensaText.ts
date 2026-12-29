import { daysBetween, type IsoDate } from "@studium-autopilot/core";
import { ALLERGEN_KINDS, type Meal, type MealDay, type Meat } from "@studium-autopilot/uni";
import type { SFSymbol } from "expo-symbols";
import type { MensaPlanState, MensaPrefs } from "../../../state/store";
import { asOf, count, euro, instant, joinParts, longDay } from "../../../ui/text";
import type { Tone } from "../../../ui/text";
import { ADDITIVE_WORD, ALLERGEN_WORD, KIND_WORD, LABEL_WORD, MEAT_WORD } from "./codeWords";
import { dietOf } from "./mensaFilter";

export interface MealTag {
  label: string;
  tone: Tone;
  symbol?: SFSymbol;
}

/**
 * What a meal is, at a glance: its diet in green with a leaf, else its meats, with "auch vegetarisch" where it offers both (pasta
 * with two sauces); then the kitchen's labels and alcohol. No mark, no tag: the app never guesses.
 */
export function mealTags(meal: Meal): MealTag[] {
  const { vegan, vegetarian } = dietOf(meal);
  const leaf = (label: string): MealTag => ({ label, tone: "good", symbol: "leaf" });
  const both = vegan && meal.vegetarian;
  const diet = both ? "vegetarisch, auch vegan" : vegan ? "vegan" : vegetarian ? "vegetarisch" : null;
  const meats: MealTag[] = meal.meats.length
    ? [{ label: meal.meats.map((meat) => MEAT_WORD[meat]).join(", "), tone: "neutral" }]
    : [];
  return [
    ...meats,
    ...(diet ? [leaf(meats.length ? `auch ${diet}` : diet)] : []),
    ...meal.labels.map((label): MealTag => ({ label: LABEL_WORD[label], tone: "accent" })),
    ...(meal.alcohol ? [{ label: "mit Alkohol", tone: "warn" as const }] : []),
  ];
}

const MARK_MEAT: ReadonlyMap<string, Meat> = new Map<string, Meat>([
  ["F", "fish"],
  ["G", "poultry"],
  ["K", "veal"],
  ["L", "lamb"],
  ["R", "beef"],
  ["S", "pork"],
  ["W", "game"],
]);

function markWord(token: string): string | null {
  const meat = MARK_MEAT.get(token);
  if (meat) return MEAT_WORD[meat];
  if (/^veg(an)?$/i.test(token)) return "vegan";
  return token === "V" ? "vegetarisch" : null;
}

/**
 * The marks inside a part as words, where they say which choice is which: "Penne mit Bolognese (Rind) oder Tomatensoße
 * (vegetarisch)". A mark that repeats the word before it goes ("mit vegetarischen [V] Komponenten").
 */
export function choiceText(part: string): string {
  return part
    .replace(/\s*\[([^[\]]*)\]/g, (_, mark: string, at: number) => {
      const before = part.slice(0, at).toLowerCase();
      const words = mark
        .split(/[\s/|,]+/)
        .map(markWord)
        .filter((word) => word !== null && !before.slice(-word.length - 3).includes(word));
      return words.length ? ` (${words.join(", ")}) ` : " ";
    })
    .replace(/\s+/g, " ")
    .replace(/ (?=[,;])/g, "")
    .trim();
}

/** The dish, and what comes with it: "Paniertes Putenschnitzel" and "Bratensoße, Buntes Gemüse, Spätzle". */
export function mealNames(meal: Meal): { dish: string; with: string } {
  const [dish = "", ...rest] = meal.choices ? meal.choices.map(choiceText) : meal.parts;
  return { dish: dish.charAt(0).toUpperCase() + dish.slice(1), with: rest.join(", ") };
}

/** The counter's name without the diet word the tags already say, its short forms written out: "Dessert vorport." → "Dessert vorportioniert". */
export function lineLabel(meal: Meal): string {
  const plain = meal.line
    .replace(/\s*\b(?:vegan|vegetarisch|veget\.|Fleisch)(?=\s|$)/gi, "")
    .replace(/\s*100\s*g\b/i, "")
    .replace(/\bvorport\./i, "vorportioniert")
    .replace(/\bSB\b/, "zur Selbstbedienung")
    .replace(/\/\s+/g, "/")
    .replace(/\s+/g, " ")
    .trim();
  return plain || meal.line;
}

/** A counter that only repeats the dish ("Steakhouse Pommes", "Salat-/Gemüsebuffet") says nothing: "". */
export function counterOf(meal: Meal): string {
  const line = lineLabel(meal);
  const bare = (text: string) => text.toLowerCase().replace(/\bund\b|[^\p{L}]/gu, "");
  return bare(meal.parts.join(" ")).startsWith(bare(line)) ? "" : line;
}

export function priceOf(meal: Meal, price: MensaPrefs["price"]): number | null {
  return price === "guest" ? meal.guestPrice : meal.studentPrice;
}

/** "je 100 g", for a buffet paid by weight; else "". */
export function priceUnit(meal: Meal): string {
  return /100\s*g/i.test(meal.line) ? "je 100 g" : "";
}

/** "Gluten (Weizen, Dinkel), Ei": the grain or nut behind a group where the feed names it. Unknown codes as the feed writes them. */
export function allergenNames(meal: Meal): string {
  const named = meal.allergens.map((allergen) => {
    const kinds = meal.allergenKinds.filter((kind) => ALLERGEN_KINDS[kind] === allergen).map((kind) => KIND_WORD[kind]);
    return kinds.length ? `${ALLERGEN_WORD[allergen]} (${kinds.join(", ")})` : ALLERGEN_WORD[allergen];
  });
  return [...named, ...meal.otherAllergens].join(", ");
}

export interface MealFact {
  label: string;
  text: string;
}

/** Everything the feed says of a meal beyond its row, each fact named even where the feed gives none. */
export function mealFacts(meal: Meal): MealFact[] {
  const unit = priceUnit(meal);
  const price = (cents: number | null) =>
    cents === null ? "nicht angegeben" : [euro(cents), unit].filter(Boolean).join(" ");
  const additives = [...meal.additives.map((additive) => ADDITIVE_WORD[additive]), ...meal.otherAdditives].join(", ");
  return [
    { label: "Studierende", text: price(meal.studentPrice) },
    { label: "Beschäftigte, Gäste", text: price(meal.guestPrice) },
    { label: "Allergene", text: allergenNames(meal) || "keine angegeben" },
    { label: "Zusatzstoffe", text: additives || "keine angegeben" },
    ...(meal.co2 === null ? [] : [{ label: "CO₂ pro Portion", text: `${meal.co2} g` }]),
  ];
}

/** VoiceOver's name for a meal's row: everything the row shows, in reading order. */
export function mealLabel(meal: Meal, price: MensaPrefs["price"], notes: readonly string[]): string {
  const names = mealNames(meal);
  const cents = priceOf(meal, price);
  return [
    names.dish,
    names.with,
    counterOf(meal),
    ...mealTags(meal).map((tag) => tag.label),
    cents === null ? "Preis nicht angegeben" : [euro(cents), priceUnit(meal)].filter(Boolean).join(" "),
    ...notes,
  ]
    .filter(Boolean)
    .join(", ");
}

/** The plan's days from today on that have meals. */
export function shownDays(days: readonly MealDay[], today: IsoDate): readonly MealDay[] {
  return days.filter((day) => day.date >= today && day.meals.length > 0);
}

/**
 * The day the page opens on: the next one the student can still eat at, so not today once its food is over (`servingOver`), unless
 * no other day follows. `chosen` stays as long as it has a plan, on another canteen too, so two canteens compare on one day.
 */
export function dayToShow(
  days: readonly MealDay[],
  today: IsoDate,
  servingOver: boolean,
  chosen: IsoDate | null,
): MealDay | undefined {
  const picked = days.find((day) => day.date === chosen);
  return picked ?? days.find((day) => !(servingOver && day.date === today)) ?? days[0];
}

/** "Heute, Montag, 9. November"; another day without a word before it. */
export function dayTitle(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, date);
  const word = days === 0 ? "Heute, " : days === 1 ? "Morgen, " : "";
  return `${word}${longDay(date)}`;
}

/** VoiceOver's name for a day of the strip: "Morgen, Dienstag, 10. November, 4 Gerichte". */
export function dayOptionLabel(day: MealDay, today: IsoDate): string {
  const mains = day.meals.filter((meal) => !meal.side).length;
  return `${dayTitle(day.date, today)}, ${mains ? count(mains, "Gericht", "Gerichte") : "nur Beilagen"}`;
}

export interface MensaStatus {
  text: string;
  warn: boolean;
}

const PROBLEM_TEXT: Readonly<Record<NonNullable<MensaPlanState["problem"]>, string>> = {
  offline: "Keine Verbindung",
  unavailable: "Studierendenwerk nicht erreichbar",
  unrecognised: "Speiseplan nicht lesbar",
};

/** The line beside the canteen: when the plan was fetched, that it is loading, or why it is older ("Keine Verbindung · Stand 09:12"). */
export function mensaStatus(plan: MensaPlanState | undefined, loading: boolean, today: IsoDate): MensaStatus {
  if (loading) return { text: "Lädt …", warn: false };
  if (!plan) return { text: "", warn: false };
  const at = plan.fetchedAt;
  if (plan.problem) return { text: joinParts(PROBLEM_TEXT[plan.problem], at !== null && asOf(at, today)), warn: true };
  return { text: at === null ? "" : `Aktualisiert ${instant(at, today)}`, warn: false };
}
