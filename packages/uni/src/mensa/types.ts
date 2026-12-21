/**
 * The meal plans of the Studierendenwerk Tübingen-Hohenheim's canteens in Tübingen, as the app keeps them: one plan per canteen,
 * days with meals, student prices in cents and the marks the feed carries. The feed's own words (a counter's name, a meal's
 * parts) stay as they are; the app writes everything else.
 */
import type { Address, IsoDate, Source, WeeklySlot } from "@studium-autopilot/core";

export type CanteenId =
  | "morgenstelle"
  | "wilhelmstrasse"
  | "cafeteria-morgenstelle"
  | "cafeteria-wilhelmstrasse"
  | "prinz-karl";

export interface Canteen {
  id: CanteenId;
  /** The Studierendenwerk's number for it in the feed (`/canteens/621`). */
  feed: string;
  name: string;
  address: Address;
  /** Its page on the Studierendenwerk's site, with the plan and the opening hours. */
  page: string;
  /** When it is open (a Mensa: when it serves food), as the Studierendenwerk's overview said on `hoursSource.checked`. */
  hours: readonly WeeklySlot[];
  /** A cafeteria's warm meals, where they are served for less than the whole day ("Tagesessen 11:00–14:30"). */
  meals?: { start?: number; end: number };
  /** Closed until further notice ("Aktuell geschlossen"): no hours. */
  closed?: boolean;
  hoursSource: Source;
}

export type Meat = "fish" | "poultry" | "veal" | "lamb" | "beef" | "pork" | "game";

/** The 14 allergens the law requires to be declared, in the law's order (LMIV, Annex II). */
export const ALLERGENS = [
  "gluten",
  "crustaceans",
  "egg",
  "fish",
  "peanut",
  "soy",
  "milk",
  "nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export interface Meal {
  /** The counter or menu line as the feed names it ("Tagesmenü vegan", "Salat-/ Gemüsebuffet 100g"). */
  line: string;
  /** The meal's parts with the feed's marks removed ("Szegediner Tofugulasch mit Kräuterkartoffeln", "Endiviensalat"). */
  parts: readonly string[];
  /** Buffets, side dishes and desserts: there every day, beside the meals. */
  side: boolean;
  /** Marked vegan, or vegetarian, somewhere in the meal; a meal can carry these and a meat (pasta with two sauces). */
  vegan: boolean;
  vegetarian: boolean;
  meats: readonly Meat[];
  allergens: readonly Allergen[];
  /** Allergen codes this reader doesn't know, as the feed writes them: shown as they are, never dropped. */
  otherAllergens: readonly string[];
  alcohol: boolean;
  /** For students, in cents; null where the feed gives none. */
  studentPrice: number | null;
}

export interface MealDay {
  date: IsoDate;
  meals: readonly Meal[];
}

export type MealPlanRead =
  /** Days in date order; `skipped` counts entries without a date or a name, which the app reports. No days: no plan published. */
  | { kind: "plan"; days: readonly MealDay[]; skipped: number }
  /** Not the feed's shape (no JSON, another structure): keep the last plan and say so. */
  | { kind: "unrecognised" };

export type MealPlanResult =
  | MealPlanRead
  /** No connection, or no answer in time. */
  | { kind: "offline" }
  /** The server answered with an error status (busy, maintenance, gone). */
  | { kind: "unavailable"; status: number };
