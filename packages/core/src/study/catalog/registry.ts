/**
 * The programmes the app knows, each with its bundled catalog. The profile keeps the student's programme id; a profile without
 * one (every profile from before the choice existed) is EcoBA, the programme the app started with. Ids name the version of the
 * regulations (`-po2023`) and are never reused or removed: new regulations get a new id next to the old one.
 */
import shortNames from "../../../data/short-names.json";
import type { StudyProfile } from "../profile";
import type { ProgrammeCatalog } from "../rules/types";
import { BACHELOR } from "./bundled/bachelor";
import type { Programme, ProgrammeId } from "./bundled/entry";
import { MASTER } from "./bundled/master";
import { MINOR } from "./bundled/minor";
import { TEACHING } from "./bundled/teaching";
import { parseCatalog } from "./load";
import { OTHER_CATALOG_SOURCE, OTHER_PROGRAMME } from "./other";

export type { Degree, Programme, ProgrammeId } from "./bundled/entry";

export const DEFAULT_PROGRAMME: ProgrammeId = "ecoba-po2023";

// In picker order: by degree, then by name. Each degree's catalogs are in a file of its own (`bundled/`), where a new one goes.
const BUNDLED = [...BACHELOR, ...MASTER, ...TEACHING, ...MINOR];

/** Every programme the app has a catalog for, grouped by degree and by name within a group. */
export const PROGRAMMES: readonly Programme[] = BUNDLED.map(({ json: _json, ...programme }) => programme);

/**
 * The programmes a student picks, or finds in the university's list: every catalog but a Lehramt degree's Bildungswissenschaften,
 * a Studienbereich and no Studiengang, whose slot the degree fills by itself (`degreeOf`).
 */
export const PICKABLE_PROGRAMMES: readonly Programme[] = PROGRAMMES.filter((programme) => programme.part?.role !== "education");

/**
 * The student's programme: the profile's, `OTHER_PROGRAMME` for one the app has no catalog for yet, or EcoBA for a profile
 * without one or with an id this version doesn't have.
 */
export function programmeOf(profile: Pick<StudyProfile, "programme">): ProgrammeId {
  const id = profile.programme;
  if (id === OTHER_PROGRAMME) return OTHER_PROGRAMME;
  return id !== undefined && BUNDLED.some((entry) => entry.id === id) ? id : DEFAULT_PROGRAMME;
}

/** The student's programme isn't in the app yet: the app runs without the pages its regulations make (`other.ts`). */
export function isOtherProgramme(profile: Pick<StudyProfile, "programme">): boolean {
  return programmeOf(profile) === OTHER_PROGRAMME;
}

const parsed = new Map<ProgrammeId, ProgrammeCatalog>();

/**
 * The bundled catalog of a programme, EcoBA by default; `OTHER_PROGRAMME`'s is empty. Its validity is a build-time fact checked
 * by the tests, so a failure here is a programming error and throws, as does an unknown id (`programmeOf` resolves profiles).
 * Parsed once per programme and process: validating costs real time on Hermes.
 */
export function bundledCatalog(id: ProgrammeId = DEFAULT_PROGRAMME): ProgrammeCatalog {
  const cached = parsed.get(id);
  if (cached) return cached;
  const json = id === OTHER_PROGRAMME ? OTHER_CATALOG_SOURCE : BUNDLED.find((candidate) => candidate.id === id)?.json;
  if (!json) throw new Error(`No bundled catalog ${id}`);
  const result = parseCatalog(json);
  if (result.kind === "invalid") throw new Error(`Bundled catalog ${id} is invalid: ${result.issues.join("; ")}`);
  const catalog = withShortNames(result.catalog);
  parsed.set(id, catalog);
  return catalog;
}

const SHORT_NAMES: Readonly<Record<string, string>> = shortNames;

/**
 * The catalog with the short names that make each module fit a week box (`data/short-names.json`, keyed by module code, which
 * names one module in every catalog), in place of its own short name or none. The app's generator writes that file
 * (`apps/mobile/src/screens/model/shortNames.ts`), measuring the names against the narrowest iPhone's box, which only the app
 * knows; the catalog files stay as their sources give them.
 */
function withShortNames(catalog: ProgrammeCatalog): ProgrammeCatalog {
  const modules = catalog.modules.map((module) => {
    const short = SHORT_NAMES[module.code];
    return short === undefined ? module : { ...module, short };
  });
  return { ...catalog, modules };
}
