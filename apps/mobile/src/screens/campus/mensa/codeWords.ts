/** The words for a meal's marks: as the Studierendenwerk's own plan and legend say them, in the app's spelling. */
import type { Additive, Allergen, AllergenKind, MealLabel, Meat } from "@studium-autopilot/uni";
import type { MealCode } from "../../../state/store";

export const MEAT_WORD: Readonly<Record<Meat, string>> = {
  fish: "Fisch",
  poultry: "Geflügel",
  veal: "Kalb",
  lamb: "Lamm",
  beef: "Rind",
  pork: "Schwein",
  game: "Wild",
};

export const ALLERGEN_WORD: Readonly<Record<Allergen, string>> = {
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

export const KIND_WORD: Readonly<Record<AllergenKind, string>> = {
  wheat: "Weizen",
  rye: "Roggen",
  barley: "Gerste",
  oats: "Hafer",
  spelt: "Dinkel",
  kamut: "Kamut",
  almond: "Mandeln",
  hazelnut: "Haselnüsse",
  walnut: "Walnüsse",
  cashew: "Cashewnüsse",
  pecan: "Pecannüsse",
  brazilNut: "Paranüsse",
  pistachio: "Pistazien",
  macadamia: "Macadamianüsse",
  queenslandNut: "Queenslandnüsse",
};

export const ADDITIVE_WORD: Readonly<Record<Additive, string>> = {
  1: "Farbstoff",
  2: "Konservierungsstoff",
  3: "Nitritpökelsalz",
  4: "Antioxidationsmittel",
  5: "Geschmacksverstärker",
  6: "geschwefelt",
  7: "geschwärzt",
  8: "gewachst",
  9: "Süßungsmittel",
  10: "Phenylalaninquelle",
  11: "Phosphat",
};

export const LABEL_WORD: Readonly<Record<MealLabel, string>> = {
  recommended: "Empfehlung",
  organic: "Bio",
  mensaVital: "mensaVital",
};

const words: ReadonlyMap<MealCode, string> = new Map<MealCode, string>([
  ...Object.entries(MEAT_WORD).map(([key, word]) => [`meat:${key as Meat}`, word] as const),
  ...Object.entries(ALLERGEN_WORD).map(([key, word]) => [`allergen:${key as Allergen}`, word] as const),
  ...Object.entries(KIND_WORD).map(([key, word]) => [`kind:${key as AllergenKind}`, word] as const),
  ...Object.entries(ADDITIVE_WORD).map(([key, word]) => [`additive:${Number(key) as Additive}`, word] as const),
  ["alcohol", "Alkohol"],
]);

export const codeWord = (code: MealCode): string => words.get(code) ?? code;
