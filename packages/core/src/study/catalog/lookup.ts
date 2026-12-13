/** Lookups over a programme catalog. Plain scans: a catalog of a few hundred modules makes an index unnecessary. */
import { moduleCodeInText, type ModuleCode } from "../../moduleCode";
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
  // A degree made of parts keeps each part's prefix.
  const prefixes = new Set([catalog.codePrefix, ...(catalog.composition?.parts.map((part) => part.codePrefix) ?? [])]);
  for (const prefix of prefixes) {
    if (!prefix) continue;
    for (const module of catalog.modules) {
      const printed = module.code.startsWith(prefix) ? module.code.slice(prefix.length) : "";
      if (printed && !written.has(printed)) written.set(printed, module);
    }
  }
  if (written.size === 0) return () => null;
  // Longest first, so of two codes starting at the same place (`GEO 21-1`, `GEO 21`) the whole one wins.
  const words = [...written.keys()].sort((a, b) => b.length - a.length).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(?:^|[^A-Za-z0-9])(${words.join("|")})(?=[^A-Za-z0-9]|$)`);
  return (text) => {
    const match = pattern.exec(text);
    return match ? (written.get(match[1] ?? "") ?? null) : null;
  };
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
