/**
 * Reads the Studierendenwerk's meal-plan feed (`/wp-json/mealplans/v1/canteens/<feed>`): `{ "<feed>": { menus: [...] } }`, or
 * `[]` for a canteen without a plan. Each menu is one meal on one day: `menuDate`, `menuLine`, `menu` (its parts, marks in
 * brackets: "[vegan]", "[V]", "[S/R]"), `studentPrice` ("3,70", or "-"), `meats`, `icons`, `filtersInclude` and `allergens`
 * (codes: "Gl-a", "ML", "ALK"). The feed is undocumented, so the reader is lenient per entry and strict about the frame: a
 * frame it doesn't know is `unrecognised`, never an empty plan.
 */
import { cleanLine, isIsoDate, truncate } from "@studium-autopilot/core";
import { ALLERGENS, type Allergen, type Meal, type MealDay, type MealPlanRead, type Meat } from "./types";

/** About 90 menus for three weeks of a large Mensa; far more is not this feed. */
const MAX_MENUS = 1000;
const MAX_PARTS = 12;
const PART_MAX = 200;
const LINE_MAX = 80;

const MEAT: Readonly<Record<string, Meat>> = {
  F: "fish",
  G: "poultry",
  K: "veal",
  L: "lamb",
  R: "beef",
  S: "pork",
  W: "game",
};

/** The legend of the Studierendenwerk's allergen codes (its page "Allergene & Zusatzstoffe"); sub-codes ("Gl-a") count as their group. */
const ALLERGEN: Readonly<Record<string, Allergen>> = {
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
};

const UNRECOGNISED: MealPlanRead = { kind: "unrecognised" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** A mark in brackets ("[S/R]", "[vegan ]") or of `icons`, split into its tokens. */
const tokens = (mark: string): string[] => mark.split(/[\s/|,]+/).filter(Boolean);

const MARK = /\[([^[\]]*)\]/g;

interface Marks {
  vegan: boolean;
  vegetarian: boolean;
  meats: Set<Meat>;
}

function addMark(marks: Marks, token: string): void {
  if (/^veg(an)?$/i.test(token)) marks.vegan = true;
  else if (token === "V") marks.vegetarian = true;
  else {
    const meat = MEAT[token];
    if (meat) marks.meats.add(meat);
  }
}

/** "3,70" → 370; anything else ("-", "") → null. */
function cents(value: unknown): number | null {
  const match = typeof value === "string" ? /^\s*(\d{1,3}),(\d{2})\s*€?\s*$/.exec(value) : null;
  return match ? Number(match[1]) * 100 + Number(match[2]) : null;
}

function readAllergens(codes: readonly string[]): Pick<Meal, "allergens" | "otherAllergens" | "alcohol"> {
  const known = new Set<Allergen>();
  const other: string[] = [];
  let alcohol = false;
  for (const raw of codes) {
    const code = cleanLine(raw);
    if (!code) continue;
    if (code.toUpperCase() === "ALK") alcohol = true;
    else {
      const allergen = ALLERGEN[code.split("-")[0] ?? ""];
      if (allergen) known.add(allergen);
      else {
        // Deduplicated as kept: two long codes that cut to the same text are one entry.
        const kept = truncate(code, 12);
        if (!other.includes(kept)) other.push(kept);
      }
    }
  }
  return { allergens: ALLERGENS.filter((a) => known.has(a)), otherAllergens: other, alcohol };
}

function readMeal(entry: unknown): { date: string; meal: Meal } | null {
  if (!isRecord(entry) || typeof entry.menuDate !== "string" || !isIsoDate(entry.menuDate)) return null;
  const line = truncate(cleanLine(typeof entry.menuLine === "string" ? entry.menuLine : ""), LINE_MAX);
  const marks: Marks = { vegan: /vegan/i.test(line), vegetarian: /vegetarisch|veget\./i.test(line), meats: new Set() };
  const parts: string[] = [];
  for (const raw of strings(entry.menu).slice(0, MAX_PARTS)) {
    for (const [, mark = ""] of raw.matchAll(MARK)) tokens(mark).forEach((token) => addMark(marks, token));
    const part = cleanLine(raw.replace(MARK, " ")).replace(/^[\s,;]+|[\s,;]+$/g, "");
    if (part) parts.push(truncate(part, PART_MAX));
  }
  if (!parts.length) return null;
  for (const mark of [...strings(entry.icons), ...strings(entry.filtersInclude), ...strings(entry.meats)])
    tokens(mark).forEach((token) => addMark(marks, token));
  return {
    date: entry.menuDate,
    meal: {
      line,
      parts,
      side: /buffet|beilage|dessert/i.test(line),
      vegan: marks.vegan,
      vegetarian: marks.vegetarian,
      meats: [...marks.meats],
      ...readAllergens(strings(entry.allergens)),
      studentPrice: cents(entry.studentPrice),
    },
  };
}

/** The plan of the canteen with feed number `feed`, from the feed's text. */
export function readMealPlan(text: string, feed: string): MealPlanRead {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return UNRECOGNISED;
  }
  // A canteen without a plan answers with an empty list.
  if (Array.isArray(json)) return json.length === 0 ? { kind: "plan", days: [], skipped: 0 } : UNRECOGNISED;
  const canteen = isRecord(json) ? json[feed] : undefined;
  if (!isRecord(canteen) || !Array.isArray(canteen.menus) || canteen.menus.length > MAX_MENUS) return UNRECOGNISED;
  const byDate = new Map<string, Meal[]>();
  let skipped = 0;
  for (const entry of canteen.menus) {
    const read = readMeal(entry);
    if (!read) {
      skipped++;
      continue;
    }
    const meals = byDate.get(read.date) ?? [];
    // The feed lists some meals twice, word for word (another id, the same line, parts, marks and price): a second row would
    // tell the student nothing. A meal that differs in anything shown stays.
    const copy = JSON.stringify(read.meal);
    if (!meals.some((meal) => JSON.stringify(meal) === copy)) byDate.set(read.date, [...meals, read.meal]);
  }
  // Menus but none readable: the entries changed shape, which must not look like a day without a plan.
  if (canteen.menus.length > 0 && byDate.size === 0) return UNRECOGNISED;
  const days: MealDay[] = [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, meals]) => ({ date, meals: [...meals.filter((m) => !m.side), ...meals.filter((m) => m.side)] }));
  return { kind: "plan", days, skipped };
}
