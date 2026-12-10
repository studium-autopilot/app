/**
 * Short names for the modules whose own name a week box can't hold (Philip, 17.11.: a box names its module readably, not by
 * the title's first words). `shortNameMap` runs over every bundled catalog with the narrowest iPhone's 45-minute box as `fits`;
 * the test beside it keeps `packages/core/data/short-names.json` equal to the result (`npx vitest run <test> -u` writes it), and
 * core's `bundledCatalog` reads that file, so rows, ≡, search, the week and the widgets name a module alike. The app never runs
 * this at start.
 *
 * A module keeps its own name where it fits: the source's short name (the template's `kurz`), else its title, in its shorter
 * forms too (`nameForms`: "Corporate Strategy" for "Corporate Strategy: M&A and Divestitures"). Else the first form of the
 * rules (`ruleForms`) that fits, each step on top of the one before. A thesis is named by its kind even where its own name fits.
 * Only where no rule form fits, or the first that fits (or the own name) reads badly or like another module of a catalog, the
 * curated table (`SHORT_NAME_TABLE`, each entry with its reason). The extracted handbooks
 * hold no short names of their own (read 17.11.); Alma's module texts are not read for this.
 */
import { nameForms } from "../../ui/boxLines";
import { SHORT_NAME_TABLE } from "./shortNameTable";

export interface NamedModule {
  readonly code: string;
  readonly title: string;
  /** The source's own short name (the template's `kurz`). */
  readonly short?: string;
}

/** Whether `name` stands whole in the narrowest week box the names are made for. */
export type Fits = (name: string) => boolean;

/** Where a module's week name comes from; `none`: nothing fits, the box shows the title's first words. */
export type ShortNameSource = "own" | "rule" | "table" | "none";

export interface ShortName {
  name: string;
  source: ShortNameSource;
}

/** A title's last word where it numbers a series ("Banking and Finance III", "Sustainable Governance A"). */
const SERIES = /^(.+?) ([IVX]+|\d+|[A-D])$/;

/**
 * Titles named by their kind: a catalog holds one thesis and one "Advanced Topics" core module, and the programme they name is
 * the catalog's own.
 */
const KINDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:Master Thesis|Masterarbeit)\b.*/, "Masterarbeit"],
  [/^(?:Bachelor Thesis|Bachelorarbeit)\b.*/, "Bachelorarbeit"],
  [/^Advanced Topics in .*/, "Advanced Topics"],
];

/** Openings that say what kind of course follows, cut as German cuts them ("Einf. BWL"; Philip's brief, 17.11.). */
const OPENINGS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:Einführung in (?:die|den|das)|Introduction to) /, "Einf. "],
  [/^(?:Grundlagen der|Foundations in) /, "Grdl. "],
];

/** Wording that names no subject, so the subject is what remains ("Topics in Public Policy I" → "Public Policy I"). */
const FILLER: readonly RegExp[] = [
  /^(?:Current |Selected |Specific |Innovative |Empirical |Core )?Topics(?: in)? /,
  /^(?:Current |Selected |Modern )Issues in /,
  /^Aspects of /,
  /^Aspekte (?:der|in) /,
  / für Lehramtsstudierende$/,
];

/**
 * Subjects by the word German students use for them, as the catalog's own short names do ("Mikro II" for Microeconomics II,
 * "ReWe & Steuern").
 */
const SUBJECTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:Mikroökonomik|Microeconomics)\b/g, "Mikro"],
  [/\b(?:Makroökonomik|Macroeconomics)\b/g, "Makro"],
  [/\bMachine Learning\b/g, "ML"],
  [/\bBetriebswirtschaftslehre\b/g, "BWL"],
  [/\bVolkswirtschaftslehre\b/g, "VWL"],
  [/\bWirtschaftswissenschaft\b/g, "WiWi"],
  [/\bRechnungswesen\b/g, "ReWe"],
];

/**
 * Abbreviations as German writes them, a full stop where the word is cut ("Quant. Methoden", "Inv. & Fin."). Taken one word at a
 * time, the longest first, until the name fits: a name keeps every word it has room for.
 */
const ABBREVIATIONS: Readonly<Record<string, string>> = {
  Introduction: "Einf.",
  Grundlagen: "Grdl.",
  International: "Int.",
  Internationale: "Int.",
  Management: "Mgmt.",
  Organisation: "Org.",
  Organization: "Org.",
  Organizational: "Org.",
  Wahrscheinlichkeit: "Wahrsch.",
  Mathematical: "Math.",
  Quantitative: "Quant.",
  Computational: "Comp.",
  Finance: "Fin.",
  Financial: "Fin.",
  Accounting: "Acc.",
  Economics: "Econ.",
  Economic: "Econ.",
  Advanced: "Adv.",
  Sustainable: "Sust.",
  Corporate: "Corp.",
  Steuerliches: "Steuerl.",
  Ökonomische: "Ökon.",
  Praktische: "Prakt.",
  Besteuerung: "Steuern",
};

/** Every form of `title` the rules give, in the order they are tried. */
export function ruleForms(title: string): string[] {
  const forms: string[] = [];
  const add = (form: string) => {
    const clean = form.replace(/\s+/g, " ").trim();
    if (clean && !forms.includes(clean)) forms.push(clean);
  };
  let name = nameForms(title).at(-1) ?? title;
  add(name);
  for (const [pattern, kind] of KINDS) name = name.replace(pattern, kind);
  name = name.replace(/ (?:and|und) /g, " & ");
  add(name);
  for (const [pattern, short] of OPENINGS) name = name.replace(pattern, short);
  for (const filler of FILLER) name = name.replace(filler, "");
  add(name);
  for (const [pattern, word] of SUBJECTS) name = name.replace(pattern, word);
  add(name);
  const words = name.split(" ");
  const order = words
    .map((word, i) => ({ word, i }))
    .filter(({ word }) => Object.hasOwn(ABBREVIATIONS, word))
    .sort((a, b) => b.word.length - a.word.length || a.i - b.i);
  for (const { word, i } of order) {
    words[i] = ABBREVIATIONS[word] ?? word;
    add(words.join(" "));
  }
  return forms;
}

/** `title` split into the stem of its series and its number ("Banking and Finance", "III"); a title of no series stands alone. */
export function seriesOf(title: string): { stem: string; number: string | null } {
  const match = SERIES.exec(title);
  return match?.[1] && match[2] ? { stem: match[1], number: match[2] } : { stem: title, number: null };
}

/** The curated name of `title`: its own entry, else its series' entry with the title's number. */
export function curatedName(title: string): string | undefined {
  const own = SHORT_NAME_TABLE[title];
  if (own) return own.name;
  const { stem, number } = seriesOf(title);
  const entry = SHORT_NAME_TABLE[stem];
  return entry && number ? `${entry.name} ${number}` : undefined;
}

/** The first rule form at which every member of a series fits, each with its number; `undefined` where none does. */
export function ruleName(members: readonly NamedModule[], fits: Fits): Map<string, string> | undefined {
  const { stem } = seriesOf(members[0]?.title ?? "");
  const named = (form: string, module: NamedModule) => [form, seriesOf(module.title).number].filter(Boolean).join(" ");
  const form = ruleForms(stem).find((candidate) => members.every((module) => fits(named(candidate, module))));
  return form === undefined ? undefined : new Map(members.map((module) => [module.code, named(form, module)]));
}

/** The kind a title names (`KINDS`): "Masterarbeit" for "Master Thesis (Abschlussmodul)" as for every other thesis. */
function kindOf(title: string): string | undefined {
  return KINDS.find(([pattern]) => pattern.test(title))?.[1];
}

/**
 * The week name of every module: its kind where its title names one, so every thesis reads alike ("Master Thesis" beside nine
 * programmes' "Masterarbeit"); else the curated one, which overrides an own name that fits but reads like another module (the
 * box cuts B340A's title at its dash to B340's "Organisation"); else its own where it fits; else the first rule form that fits.
 * A series takes one step for all its members, the first at which every one fits ("Banking & Fin. III" beside "Banking &
 * Finance II" read as two kinds of name).
 */
export function shortNames(modules: readonly NamedModule[], fits: Fits): Map<string, ShortName> {
  const result = new Map<string, ShortName>();
  const series = new Map<string, NamedModule[]>();
  for (const module of modules) {
    const own = module.short ?? module.title;
    const kind = kindOf(module.title);
    const curated = curatedName(module.title);
    if (kind && fits(kind)) result.set(module.code, { name: kind, source: "rule" });
    else if (curated) result.set(module.code, { name: curated, source: "table" });
    else if (fits(own)) result.set(module.code, { name: own, source: "own" });
    else {
      const { stem } = seriesOf(module.title);
      series.set(stem, [...(series.get(stem) ?? []), module]);
    }
  }
  for (const members of series.values()) {
    const names = ruleName(members, fits);
    for (const module of members) {
      const name = names?.get(module.code);
      result.set(module.code, name ? { name, source: "rule" } : { name: module.short ?? module.title, source: "none" });
    }
  }
  return result;
}

/**
 * What `packages/core/data/short-names.json` holds: for each module code whose week name differs from its catalog's own (`short`,
 * else the title), that name. A code means one module in every catalog (one title each, which the test checks).
 */
export function shortNameMap(modules: readonly NamedModule[], fits: Fits): Record<string, string> {
  const names = shortNames(modules, fits);
  const entries = modules
    .map((module) => [module.code, names.get(module.code)?.name ?? module.title, module.short ?? module.title] as const)
    .filter(([, name, own]) => name !== own)
    .map(([code, name]) => [code, name] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(entries);
}
