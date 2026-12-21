import { daysBetween, type IsoDate } from "@studium-autopilot/core";
import type { Allergen, Meal, MealDay, Meat } from "@studium-autopilot/uni";
import type { MensaPlanState } from "../../state/store";
import type { RowState } from "../../ui";
import { count, euro, instant, joinParts, shortDate } from "../../ui/text";

const MEAT_WORD: Readonly<Record<Meat, string>> = {
  fish: "Fisch",
  poultry: "Geflügel",
  veal: "Kalb",
  lamb: "Lamm",
  beef: "Rind",
  pork: "Schwein",
  game: "Wild",
};

const ALLERGEN_WORD: Readonly<Record<Allergen, string>> = {
  gluten: "Gluten",
  crustaceans: "Krebstiere",
  egg: "Ei",
  fish: "Fisch",
  peanut: "Erdnuss",
  soy: "Soja",
  milk: "Milch",
  nuts: "Schalenfrüchte",
  celery: "Sellerie",
  mustard: "Senf",
  sesame: "Sesam",
  sulphites: "Sulfite",
  lupin: "Lupine",
  molluscs: "Weichtiere",
};

/**
 * The feed's marks as coloured words: "vegan" or "vegetarisch" in green; the meats in ink ("Schwein, Rind"), and with
 * them "auch vegetarisch" where the meal offers both (pasta with two sauces). A meal with vegan and vegetarian parts is
 * "vegetarisch". No mark, no word: the app never guesses.
 */
export function mealStates(meal: Meal): RowState[] {
  const plant = meal.vegan || meal.vegetarian;
  const word = meal.vegan && !meal.vegetarian ? "vegan" : "vegetarisch";
  if (!meal.meats.length) return plant ? [{ label: word, tone: "good" }] : [];
  const meats: RowState = { label: meal.meats.map((meat) => MEAT_WORD[meat]).join(", "), tone: "ink" };
  return plant ? [meats, { label: `auch ${word}`, tone: "good" }] : [meats];
}

/** "Allergene: Gluten, Ei, Milch · Alkohol"; codes the app doesn't know as the feed writes them; "" for none. */
export function allergenText(meal: Meal): string {
  const names = [...meal.allergens.map((allergen) => ALLERGEN_WORD[allergen]), ...meal.otherAllergens];
  return joinParts(names.length ? `Allergene: ${names.join(", ")}` : "", meal.alcohol ? "Alkohol" : "");
}

/** The counter's name without the diet word the states already say: "Tagesmenü vegan" → "Tagesmenü". */
export function lineLabel(meal: Meal): string {
  const plain = meal.line
    .replace(/\s*\b(?:vegan|vegetarisch|veget\.)(?=\s|$)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain || meal.line;
}

/**
 * A buffet, side or dessert with its price: "Salat- und Gemüsebuffet 1,20 € je 100 g". The price and its last word stay
 * together ("1,35 €" at the start of a line read as the price of the next item), and so do short items: the "Dazu" line breaks
 * between its items.
 */
export function sideText(meal: Meal): string {
  const name = meal.parts.join(", ");
  if (meal.studentPrice === null) return name;
  const price = `${euro(meal.studentPrice)}${/100\s*g/i.test(meal.line) ? " je 100 g" : ""}`.replace(/ /g, "\u00a0");
  const kept = name.length <= 24 ? name.replace(/ /g, "\u00a0") : name;
  return `${kept}\u00a0${price}`;
}

export interface ShownDays {
  /** Today once its food is over: one folded row above the days ahead, on a phone and an iPad alike. */
  over: MealDay | null;
  /** The days the student can still eat at, the first of them leading. */
  days: readonly MealDay[];
  /** Today has no plan though later days have (a weekend, a holiday, a closed day). */
  todayMissing: boolean;
}

/**
 * The days the page shows: from today on, at most `max` days with meals the student can still eat at; today, once `servingOver`,
 * apart (an iPhone folded it while an iPad showed it open at the same hour, review o3).
 */
export function shownDays(days: readonly MealDay[], today: IsoDate, servingOver = false, max = 5): ShownDays {
  const ahead = days.filter((day) => day.date >= today && day.meals.length > 0);
  // The last day before a break stays open after its food: folded, the page would show nothing to eat at.
  const over = servingOver && ahead[0]?.date === today && ahead.length > 1 ? ahead[0] : null;
  const open = (over ? ahead.slice(1) : ahead).slice(0, max);
  return { over, days: open, todayMissing: !over && open.length > 0 && open[0]?.date !== today };
}

/**
 * On an iPad the canteen's card takes the free cell of the open row, `open` days of `perRow`, rather than leaving it empty.
 * Without a day there is no row: the card follows the empty state, as on a phone.
 */
export function aboutInRow(open: number, perRow: number): boolean {
  return open > 0 && open < perRow;
}

/** "Heute · Mi 11.11.", "Morgen · Do 12.11.", "Mo 16.11." */
export function dayLabel(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, date);
  const when = shortDate(date, today);
  return joinParts(days === 0 ? "Heute" : days === 1 && "Morgen", when);
}

/** VoiceOver's name for a folded day: "Morgen · Mi 18.11.: 2 Gerichte, öffnen". */
export function foldedDayLabel(label: string, mains: number): string {
  return `${label}: ${count(mains, "Gericht", "Gerichte")}, öffnen`;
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
  const at = plan.fetchedAt === null ? null : instant(plan.fetchedAt, today);
  if (plan.problem) return { text: joinParts(PROBLEM_TEXT[plan.problem], at && `Stand ${at}`), warn: true };
  return { text: at ? `Aktualisiert ${at}` : "", warn: false };
}
