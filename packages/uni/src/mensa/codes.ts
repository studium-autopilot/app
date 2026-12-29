/**
 * The Studierendenwerk's codes for allergens ("Gl-a", "ML", "ALK") and additives ("4"), by the legend of its page "Allergene &
 * Zusatzstoffe" and of its plan's own filter. A code no table knows is kept as the feed writes it.
 */
import { cleanLine, truncate } from "@studium-autopilot/core";
import {
  ADDITIVES,
  ALLERGEN_KINDS,
  ALLERGENS,
  type Additive,
  type Allergen,
  type AllergenKind,
  type Meal,
} from "./types";

const ALLERGEN: ReadonlyMap<string, Allergen> = new Map(
  Object.entries({
    Gl: "gluten",
    Kr: "crustaceans",
    Ei: "egg",
    Fi: "fish",
    Er: "peanut",
    So: "soy",
    ML: "milk",
    Nu: "nuts",
    Se: "celery",
    Sn: "mustard",
    Sa: "sesame",
    Sf: "sulphites",
    Lu: "lupin",
    We: "molluscs",
  } as const),
);

const KIND: ReadonlyMap<string, AllergenKind> = new Map(
  Object.entries({
    "Gl-a": "wheat",
    "Gl-b": "rye",
    "Gl-c": "barley",
    "Gl-d": "oats",
    "Gl-e": "spelt",
    "Gl-f": "kamut",
    "Nu-a": "almond",
    "Nu-b": "hazelnut",
    "Nu-c": "walnut",
    "Nu-d": "cashew",
    "Nu-e": "pecan",
    "Nu-f": "brazilNut",
    "Nu-g": "pistachio",
    "Nu-h": "macadamia",
    "Nu-i": "queenslandNut",
  } as const),
);

/** The group a code belongs to, also one with a sub-code no table knows ("Gl-g"); undefined for a code of no known group. */
export const allergenGroup = (code: string): Allergen | undefined => ALLERGEN.get(code.split("-")[0] ?? "");

/** Room for a code nobody knows; two long ones that cut to the same text are one entry. */
const CODE_MAX = 12;

export function readAllergens(
  codes: readonly string[],
): Pick<Meal, "allergens" | "allergenKinds" | "otherAllergens" | "alcohol"> {
  const groups = new Set<Allergen>();
  const kinds = new Set<AllergenKind>();
  const other = new Set<string>();
  let alcohol = false;
  for (const raw of codes) {
    const code = cleanLine(raw);
    if (!code) continue;
    if (code.toUpperCase() === "ALK") {
      alcohol = true;
      continue;
    }
    const group = allergenGroup(code);
    const kind = KIND.get(code);
    if (group) groups.add(group);
    if (kind) kinds.add(kind);
    // A new sub-code ("Gl-g") counts as its group, and its own letters stay too.
    if (!group || (code.includes("-") && !kind)) other.add(truncate(code, CODE_MAX));
  }
  return {
    allergens: ALLERGENS.filter((allergen) => groups.has(allergen)),
    allergenKinds: (Object.keys(ALLERGEN_KINDS) as AllergenKind[]).filter((kind) => kinds.has(kind)),
    otherAllergens: [...other],
    alcohol,
  };
}

export function readAdditives(codes: readonly string[]): Pick<Meal, "additives" | "otherAdditives"> {
  const numbers = new Set<Additive>();
  const other = new Set<string>();
  for (const raw of codes) {
    const code = cleanLine(raw);
    if (!code) continue;
    const additive = ADDITIVES.find((number) => String(number) === code);
    if (additive) numbers.add(additive);
    else other.add(truncate(code, CODE_MAX));
  }
  return { additives: ADDITIVES.filter((number) => numbers.has(number)), otherAdditives: [...other] };
}
