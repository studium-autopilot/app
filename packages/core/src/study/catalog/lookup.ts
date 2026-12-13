/** Lookups over a programme catalog. Plain scans: a catalog of a few hundred modules makes an index unnecessary. */
import { asWord, moduleCodeInText, type ModuleCode } from "../../moduleCode";
import type { ModuleFacts, ProgrammeCatalog, TrackChoice, TrackId } from "../rules/types";

export function catalogModule(catalog: ProgrammeCatalog, code: ModuleCode): ModuleFacts | undefined {
  return catalog.modules.find((module) => module.code === code);
}

/**
 * The catalog's module a title names (an ILIAS course, an Alma course), else null. The first distinctive code in it decides
 * (`moduleCodeInText`), so a title with another programme's code never lands on a module of this one. Without one, any code of
 * the catalog counts as a whole word, a generic form (`OC1`) or a code as its handbook prints it without the catalog's prefix
 * (`MA-01` for `MEW-MA-01`), since among the student's own modules it names one.
 */
export function catalogModuleInText(catalog: ProgrammeCatalog, text: string): ModuleFacts | null {
  const code = moduleCodeInText(text);
  if (code !== null) return catalogModule(catalog, code) ?? null;
  let find = finders.get(catalog);
  if (!find) {
    find = ownCodeFinder(catalog);
    finders.set(catalog, find);
  }
  return find(text);
}

const finders = new WeakMap<ProgrammeCatalog, (text: string) => ModuleFacts | null>();

function ownCodeFinder(catalog: ProgrammeCatalog): (text: string) => ModuleFacts | null {
  const written = new Map<string, ModuleFacts>();
  for (const module of catalog.modules) written.set(module.code, module);
  for (const module of catalog.modules) {
    const printed = printedModuleCode(catalog, module.code);
    if (printed !== null && !written.has(printed)) written.set(printed, module);
  }
  if (written.size === 0) return () => null;
  // Longest first, so of two codes starting at the same place (`GEO 21-1`, `GEO 21`) the whole one wins.
  const words = [...written.keys()].sort((a, b) => b.length - a.length).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(asWord(`(${words.join("|")})`), "u");
  return (text) => {
    const match = pattern.exec(text);
    return match ? (written.get(match[1] ?? "") ?? null) : null;
  };
}

/**
 * Printed codes titles use for other things: a letter alone is an initial or a mark ("Prof. M. Maier", "(P) Grundpraktikum"), BA
 * and MA name the degrees ("Infotag BA/MA", "M.A."). Chemie's CHE-P, CHE-M and CHE-BA and Physik's PHY-BA and PHY-MA count in a
 * title only by their whole code.
 */
const DEGREES = new Set(["BA", "MA"]);

/**
 * A code of the catalog's `codePrefix` as its handbook prints it ("MA-01" for MEW-MA-01, "OC1" for CHE-OC1), where a word of a
 * title can stand for it among the student's own modules: two characters at least, a letter among them, not a degree. Else null.
 */
function printedModuleCode(catalog: Pick<ProgrammeCatalog, "codePrefix">, code: ModuleCode): string | null {
  const prefix = catalog.codePrefix;
  if (!prefix || !code.startsWith(prefix)) return null;
  const printed = code.slice(prefix.length);
  return printed.length >= 2 && /\p{L}/u.test(printed) && !DEGREES.has(printed) ? printed : null;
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

/** The value a per-track record holds for one track. The catalog check guarantees an entry for every track of the catalog. */
export function forTrack<T>(record: Readonly<Record<TrackId, T>>, track: TrackId): T {
  const value = record[track];
  if (value === undefined) throw new Error(`Catalog has no entry for track ${track}`);
  return value;
}
