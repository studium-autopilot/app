/** Lookups over a programme catalog. Plain scans: a catalog of a few hundred modules makes an index unnecessary. */
import type { ModuleCode } from "../../moduleCode";
import type { ModuleFacts, ProgrammeCatalog, TrackChoice, TrackId } from "../rules/types";

export function catalogModule(catalog: ProgrammeCatalog, code: ModuleCode): ModuleFacts | undefined {
  return catalog.modules.find((module) => module.code === code);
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
