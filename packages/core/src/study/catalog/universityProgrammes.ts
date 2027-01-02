/**
 * Every programme of the University of Tübingen as degree and name (`data/tuebingen-programmes.json`, from the university's
 * directory of programmes; its sources and date are in the file). A student whose programme the app doesn't have picks it here
 * instead of typing it (Philip, 12.12.: typed names brought requests for programmes Tübingen doesn't have), so requests name
 * programmes the same way and can be compared. What the app has comes from the catalogs alone: a list entry a catalog's name
 * matches is that programme (`inApp`), and picking it leads to the catalog, never to a request.
 */
import list from "../../../data/tuebingen-programmes.json";
import { foldForSearch } from "../../text";
import { PICKABLE_PROGRAMMES, type ProgrammeId } from "./registry";

export interface UniversityProgramme {
  /** Degree and name ("B.Sc. Psychologie"), at most 80 characters: what a request sends. */
  name: string;
  /** The full name where `name` leaves out a translation or subtitle to fit. */
  official?: string;
  /** The app's catalog for it (the first of its POs), or null where the app doesn't have it yet. */
  inApp: ProgrammeId | null;
}

/** A name as two spellings of one programme compare: folded, dashes, slashes and punctuation as single spaces. */
export function nameKey(name: string): string {
  return foldForSearch(name)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * The names a list entry answers to: its own and its full one, and each without the translation after the first slash, as a
 * catalog may name it ("M.Sc. Bioinformatik" for "M.Sc. Bioinformatik/Bioinformatics").
 */
function keysOf(entry: { name: string; official?: string }): string[] {
  const names = entry.official ? [entry.name, entry.official] : [entry.name];
  return names.flatMap((name) => [nameKey(name), nameKey(name.split("/")[0] ?? name)]);
}

interface Built {
  programmes: UniversityProgramme[];
  byCatalog: Map<ProgrammeId, UniversityProgramme>;
}

function build(): Built {
  const entries = list.programmes.map((entry) => {
    const programme: UniversityProgramme = {
      name: entry.name,
      ...(entry.official ? { official: entry.official } : {}),
      inApp: null,
    };
    return { programme, keys: keysOf(entry) };
  });
  const byCatalog = new Map<ProgrammeId, UniversityProgramme>();
  for (const catalog of PICKABLE_PROGRAMMES) {
    const key = nameKey(catalog.name);
    let entry = entries.find((candidate) => candidate.keys.includes(key));
    // A catalog the list doesn't name stays pickable under its own name; the tests require every catalog to be in the list.
    if (!entry) {
      entry = { programme: { name: catalog.name, inApp: null }, keys: [key] };
      entries.push(entry);
    }
    // Two POs of one programme are one entry; the first stands for it, and the picker's caller chooses the PO.
    entry.programme.inApp ??= catalog.id;
    byCatalog.set(catalog.id, entry.programme);
  }
  return { programmes: entries.map((entry) => entry.programme), byCatalog };
}

const BUILT = build();

/** The university's programmes in the list's order (by name), each once, those the app has among them. */
export const UNIVERSITY_PROGRAMMES: readonly UniversityProgramme[] = BUILT.programmes;

/** The list's entry of a catalog: how a request names a programme the app has. */
export function listedProgrammeOf(id: ProgrammeId): UniversityProgramme | undefined {
  return BUILT.byCatalog.get(id);
}

/** The entry of exactly this name, as a request named it; undefined for a name typed before the list existed. */
export function listedProgramme(name: string): UniversityProgramme | undefined {
  return UNIVERSITY_PROGRAMMES.find((programme) => programme.name === name);
}
