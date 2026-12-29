/**
 * The meal plans of the Studierendenwerk Tübingen-Hohenheim's canteens in Tübingen, as the app keeps them: one plan per canteen,
 * days with meals, student prices in cents and the marks the feed carries. The feed's own words (a counter's name, a meal's
 * parts) stay as they are; the app writes everything else.
 */
import type { Address, IsoDate, Person, Source, WeeklySlot } from "@studium-autopilot/core";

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
  /** Closed until further notice ("Aktuell geschlossen"): no hours. The overview read live overrules it (`CanteenOpening`). */
  closed?: boolean;
  hoursSource: Source;
  /** Its name on the overview of opening hours (`hoursSource.url`), which calls the Mensa Morgenstelle "Morgenstelle". */
  hoursTitle: string;
  /** Whom its page names for questions ("Ansprechpersonen"). */
  people: readonly Person[];
  /** The day `people` was read from `page`. */
  peopleChecked: IsoDate;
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

/** The grain or the nut behind "gluten" and "nuts", where the feed names it ("Gl-a", "Nu-d"), with its allergen. */
export const ALLERGEN_KINDS = {
  wheat: "gluten",
  rye: "gluten",
  barley: "gluten",
  oats: "gluten",
  spelt: "gluten",
  kamut: "gluten",
  almond: "nuts",
  hazelnut: "nuts",
  walnut: "nuts",
  cashew: "nuts",
  pecan: "nuts",
  brazilNut: "nuts",
  pistachio: "nuts",
  macadamia: "nuts",
  queenslandNut: "nuts",
} as const satisfies Readonly<Record<string, Allergen>>;
export type AllergenKind = keyof typeof ALLERGEN_KINDS;

/** The additives the law requires to be declared, by the Studierendenwerk's numbers ("(4) Antioxidationsmittel"). */
export const ADDITIVES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
export type Additive = (typeof ADDITIVES)[number];

/** What the feed's icons say beside the diet and the meats: the kitchen's recommendation, organic, the "mensaVital" line. */
export const MEAL_LABELS = ["recommended", "organic", "mensaVital"] as const;
export type MealLabel = (typeof MEAL_LABELS)[number];

export interface Meal {
  /** The counter or menu line as the feed names it ("Tagesmenü vegan", "Salat-/ Gemüsebuffet 100g"). */
  line: string;
  /** The meal's parts with the feed's marks removed ("Szegediner Tofugulasch mit Kräuterkartoffeln", "Endiviensalat"). */
  parts: readonly string[];
  /**
   * The parts with their marks where the marks differ ("Penne mit Bolognese [R] oder Tomatensoße [V]"): there the marks say which
   * choice is which. Null where one mark holds for the whole meal.
   */
  choices: readonly string[] | null;
  /** Buffets, side dishes and desserts: there every day, beside the meals. */
  side: boolean;
  /** Marked vegan, or vegetarian, somewhere in the meal; a meal can carry these and a meat (pasta with two sauces). */
  vegan: boolean;
  vegetarian: boolean;
  meats: readonly Meat[];
  allergens: readonly Allergen[];
  /** Allergen codes this reader doesn't know, as the feed writes them: shown as they are, never dropped. */
  otherAllergens: readonly string[];
  /** The grains and nuts the feed names among them. */
  allergenKinds: readonly AllergenKind[];
  alcohol: boolean;
  additives: readonly Additive[];
  /** Additive codes this reader doesn't know, as the feed writes them. */
  otherAdditives: readonly string[];
  labels: readonly MealLabel[];
  /** For students, in cents; null where the feed gives none. */
  studentPrice: number | null;
  /** For staff and guests, in cents; null where the feed gives none. */
  guestPrice: number | null;
  /** Grams of CO₂ per portion; null where the feed gives none. */
  co2: number | null;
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

/** A line of the overview of opening hours as it is written there: "Mo - Fr" | "11:30 Uhr - 14:00 Uhr". */
export interface OpeningLine {
  label: string;
  text: string;
}

/** What the Studierendenwerk's overview says of one canteen now. */
export interface CanteenOpening {
  /** Every line, the regular hours and the closures: the app shows them as they are, so a line no reader knows is never lost. */
  lines: readonly OpeningLine[];
  /** The closures among them, both days included ("23.12.26.-06.01.27" | "geschlossen"). */
  closures: readonly { start: IsoDate; end: IsoDate }[];
  /** "Aktuell" | "geschlossen": closed until further notice. */
  closed: boolean;
}

export type OpeningsRead =
  | { kind: "openings"; canteens: Readonly<Partial<Record<CanteenId, CanteenOpening>>> }
  /** Not the overview's shape. */
  | { kind: "unrecognised" };

export type OpeningsResult = OpeningsRead | { kind: "offline" } | { kind: "unavailable"; status: number };
