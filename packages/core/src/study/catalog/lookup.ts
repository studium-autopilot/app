/** Lookups over a programme catalog. Plain scans: a catalog of a few hundred modules makes an index unnecessary. */
import { asWord, moduleCodeInText, moduleCodesInText, type ModuleCode } from "../../moduleCode";
import type { StudyProfile } from "../profile";
import { moduleNamedBy } from "./courseTitle";
import { parseSemesterName } from "../semester/semesterName";
import type { AmountUnit, ModuleFacts, ProgrammeCatalog, TrackChoice, TrackId } from "../rules/types";

export function catalogModule(catalog: ProgrammeCatalog, code: ModuleCode): ModuleFacts | undefined {
  return catalog.modules.find((module) => module.code === code);
}

/**
 * The catalog's module a title names (an ILIAS course, an Alma course), else null: the first code in it that names one of the
 * student's modules. A distinctive code (`moduleCodeInText`) counts where the catalog has it; any code of the catalog counts as a
 * whole word, a generic form (`OC1`) or a code as its handbook prints it without the catalog's prefix (`MA-01` for `MEW-MA-01`),
 * since among the student's own modules it names one, but never inside or running into another module's distinctive code ("OC1" in
 * "BCH-M-OC1", "Bio-MIB" in "Bio-MIB-207", the M.Sc.'s MIB-207 as its handbook prints it). So a code
 * the catalog lacks doesn't hide a later one it has: a room ("OC1 Organische Chemie (Raum C102)", C102 has a WiWi code's form) or a
 * cross-listing ("B110 / QDS-ML3" for a QDS student). Where the faculty prints no codes, the module's own name stands for one
 * (`moduleNamedBy`).
 */
export function catalogModuleInText(catalog: ProgrammeCatalog, text: string): ModuleFacts | null {
  let find = finders.get(catalog);
  if (!find) {
    find = codeFinder(catalog);
    finders.set(catalog, find);
  }
  return find(text) ?? (catalog.coursesByTitle ? moduleNamedBy(catalog, text) : null);
}

/**
 * The module code a title names for the student: their catalog's module (`catalogModuleInText`), else the first distinctive code
 * (`moduleCodeInText`), whose module the central data or a later change of programme may know. Null without either.
 */
export function titleModuleCode(catalog: ProgrammeCatalog, text: string): ModuleCode | null {
  return catalogModuleInText(catalog, text)?.code ?? moduleCodeInText(text);
}

const finders = new WeakMap<ProgrammeCatalog, (text: string) => ModuleFacts | null>();

interface Found {
  start: number;
  length: number;
  module: ModuleFacts;
}

function codeFinder(catalog: ProgrammeCatalog): (text: string) => ModuleFacts | null {
  const written = new Map<string, ModuleFacts>();
  for (const module of catalog.modules) written.set(module.code, module);
  const printedCounts = new Map<string, number>();
  for (const module of catalog.modules) {
    const printed = printedModuleCode(catalog, module.code);
    if (printed !== null) printedCounts.set(printed, (printedCounts.get(printed) ?? 0) + 1);
  }
  for (const module of catalog.modules) {
    const printed = printedModuleCode(catalog, module.code);
    if (printed !== null && printedCounts.get(printed) === 1 && !written.has(printed)) written.set(printed, module);
  }
  // Longest first, so of two codes starting at the same place (`GEO 21-1`, `GEO 21`) the whole one wins.
  const words = [...written.keys()]
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const own = words.length ? new RegExp(asWord(`(${words.join("|")})`), "gu") : null;
  return (text) => {
    const distinctive = moduleCodesInText(text);
    let found: Found | null = null;
    for (const { code, start } of distinctive) {
      const module = catalogModule(catalog, code);
      if (!module) continue;
      found = { start, length: code.length, module };
      break;
    }
    for (const match of own ? text.matchAll(own) : []) {
      const word = match[1] ?? "";
      const start = match.index ?? 0;
      if (found && start > found.start) break;
      const module = written.get(word);
      if (!module || distinctive.some((code) => within(code, start, word.length))) continue;
      if (!found || start < found.start || word.length > found.length) found = { start, length: word.length, module };
    }
    return found?.module ?? null;
  };
}

/**
 * A word that overlaps a distinctive code is part of that code: one inside it ("OC1" in "BCH-M-OC1") and one that runs into it
 * ("Bio-MIB" in "Bio-MIB-207"). Only one that holds the whole code and more is a longer code of its own: past its end ("GEO 21-1"
 * past "GEO 21") or before its start (Physik's "PHY-BLP101" round "BLP101", a WiWi code's form).
 */
function within(code: { code: string; start: number }, start: number, length: number): boolean {
  const end = code.start + code.code.length;
  const wordEnd = start + length;
  if (wordEnd <= code.start || start >= end) return false;
  return !(start <= code.start && wordEnd >= end && length > code.code.length);
}

/**
 * Printed codes titles use for other things: a letter alone is an initial or a mark ("Prof. M. Maier", "(P) Grundpraktikum"), BA
 * and MA name the degrees ("Infotag BA/MA", "M.A."), EIN and VOR are common German words, and a mixed-case word without digits
 * ("Kritik" of ETH-Kritik) is an ordinary noun ("Kritik der reinen Vernunft"). Those count in a title only by their whole code.
 */
const GENERIC_PRINTED = new Set(["BA", "MA", "EIN", "VOR"]);

/** The catalog's `codePrefix` a code starts with; a degree made of parts keeps each part's. */
function prefixOf(catalog: Pick<ProgrammeCatalog, "codePrefix" | "composition">, code: ModuleCode): string | undefined {
  return [catalog.codePrefix, ...(catalog.composition?.parts.map((part) => part.codePrefix) ?? [])].find(
    (prefix) => prefix && code.startsWith(prefix),
  );
}

/**
 * A code of the catalog's `codePrefix` as its handbook prints it ("MA-01" for MEW-MA-01, "OC1" for CHE-OC1), where a word of a
 * title can stand for it among the student's own modules: two characters at least, a letter among them, neither a generic word
 * nor a mixed-case word without digits. Else null.
 */
export function printedModuleCode(
  catalog: Pick<ProgrammeCatalog, "codePrefix" | "composition">,
  code: ModuleCode,
): string | null {
  const prefix = prefixOf(catalog, code);
  if (!prefix) return null;
  const printed = code.slice(prefix.length);
  if (printed.length < 2 || !/\p{L}/u.test(printed) || GENERIC_PRINTED.has(printed)) return null;
  if (!/\d/.test(printed) && /\p{Ll}/u.test(printed)) return null;
  return printed;
}

/**
 * A module's code where a place has no room for the whole (a narrow box of the week, a widget's), shortened only where the short
 * form still names one module of the student's catalog: without the catalog's `codePrefix` (its printed code, "M13" for PIR-M13) or
 * the prefix every code of the catalog shares ("EC1a" for QDS-EC1a), and only where the rest begins with a letter, since a number
 * alone reads as a group's or a room's ("7a" of EWSA-7a, "009" of BEE-009). Else the whole code: programmes side by side in one
 * catalog share no prefix (the Informatik Masters' BIO-4210, INFO-4210 and ML-4210 would all read "4210").
 */
export function moduleShortCode(catalog: ProgrammeCatalog, code: ModuleCode): string {
  let shorts = shortCodes.get(catalog);
  if (!shorts) {
    shorts = shortCodesOf(catalog);
    shortCodes.set(catalog, shorts);
  }
  return shorts.get(code) ?? code;
}

const shortCodes = new WeakMap<ProgrammeCatalog, ReadonlyMap<ModuleCode, string>>();

function sharedDashPrefix(codes: readonly ModuleCode[]): string {
  const first = codes[0] ?? "";
  let shared = "";
  let from = 0;
  while (true) {
    const dash = first.indexOf("-", from);
    if (dash <= 0) break;
    const candidate = first.slice(0, dash + 1);
    if (!codes.every((code) => code.startsWith(candidate) && /^\p{L}/u.test(code.slice(candidate.length)))) break;
    shared = candidate;
    from = dash + 1;
  }
  return shared;
}

function shortCodesOf(catalog: ProgrammeCatalog): ReadonlyMap<ModuleCode, string> {
  const codes = catalog.modules.map((module) => module.code);
  const shared = sharedDashPrefix(codes);
  const restOf = (code: ModuleCode): string | null => {
    const prefix = prefixOf(catalog, code) ?? shared;
    const rest = prefix && code.startsWith(prefix) ? code.slice(prefix.length) : "";
    return /^\p{L}/u.test(rest) ? rest : null;
  };
  const rests = new Map(codes.map((code) => [code, restOf(code)]));
  // How many modules a text could stand for: its own code, and the short form of another.
  const shown = new Map<string, number>();
  for (const [code, rest] of rests)
    for (const text of rest === null ? [code] : [code, rest]) shown.set(text, (shown.get(text) ?? 0) + 1);
  const shorts = new Map<ModuleCode, string>();
  for (const [code, rest] of rests) if (rest !== null && shown.get(rest) === 1) shorts.set(code, rest);
  return shorts;
}

/**
 * A module's name where space is tight (the week's boxes, the widgets): its short name, else its title; the code for a module
 * the catalog doesn't have.
 */
export function moduleShortName(catalog: ProgrammeCatalog, code: ModuleCode): string {
  const module = catalogModule(catalog, code);
  return module?.short ?? module?.title ?? code;
}

/**
 * The student's track if the catalog has it; a programme with a single track has it chosen from the start. `null` while the
 * choice is open, and for an id the catalog doesn't know (a profile kept from another programme), which counts as open too.
 */
export function chosenTrack(catalog: { tracks: readonly { id: TrackId }[] }, track: TrackChoice): TrackId | null {
  if (catalog.tracks.some((t) => t.id === track)) return track;
  const [only, ...more] = catalog.tracks;
  return only && more.length === 0 ? only.id : null;
}

/** What the catalog's amounts count. */
export function unitOf(catalog: Pick<ProgrammeCatalog, "unit">): AmountUnit {
  return catalog.unit ?? "ects";
}

/** The study start decides the track (a plan each for winter and summer), so the student has none to choose. */
export function trackByStart(catalog: Pick<ProgrammeCatalog, "tracks">): boolean {
  return catalog.tracks.some((track) => track.start !== undefined);
}

/**
 * The profile as the catalog's rules read it: with the track its study start decides (`trackByStart`), whatever track it stored;
 * unchanged for every other catalog. Open while the start isn't entered.
 */
export function profileInCatalog(catalog: Pick<ProgrammeCatalog, "tracks">, profile: StudyProfile): StudyProfile {
  if (!trackByStart(catalog)) return profile;
  const term = profile.studyStart === null ? undefined : parseSemesterName(profile.studyStart)?.term;
  return { ...profile, track: catalog.tracks.find((track) => track.start === term)?.id ?? "open" };
}

/** The value a per-track record holds for one track. The catalog check guarantees an entry for every track of the catalog. */
export function forTrack<T>(record: Readonly<Record<TrackId, T>>, track: TrackId): T {
  const value = record[track];
  if (value === undefined) throw new Error(`Catalog has no entry for track ${track}`);
  return value;
}
