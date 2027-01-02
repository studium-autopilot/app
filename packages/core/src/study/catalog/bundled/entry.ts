/** A bundled programme's entry: its facts for the picker and the profile, read from its catalog file and rules. */
import { studyRulesOf } from "../../regulations/registry";
import type { PoValidity } from "../../regulations/types";
import { FACULTIES, PART_ROLES, type CatalogPart, type Faculty } from "../../rules/types";

export type ProgrammeId = string;
/** How the picker groups programmes: Lehramt (`teaching`) is B.Ed. and M.Ed., `stateExam` a Staatsexamen, `theology` the Protestant church's exam or the Diplom for its ministry, `minor` a Nebenfach of a Bachelor. */
export type Degree = "bachelor" | "master" | "teaching" | "stateExam" | "theology" | "minor";

export interface Programme {
  id: ProgrammeId;
  /** The official name, as the catalog has it ("B.Sc. International Economics"). */
  name: string;
  degree: Degree;
  /** The department that runs it, as the catalog has it (`wiwi`). */
  department: string;
  faculty: Faculty;
  /**
   * The programme across its POs: the id without its `-po<year>`, for a renamed programme its successor's. The picker lists it
   * once under each of its names and asks for the PO only where two fit the student's study start (`poChoices`).
   */
  family: string;
  /** Which PO the catalog is, from the programme's rules. */
  po: PoValidity;
  /** Where the catalog is one part of a degree made of parts (`catalog/degree.ts`). */
  part?: CatalogPart;
}

/** The fields of a catalog file the registry reads before parsing it. */
export interface CatalogJson {
  id: string;
  programme: string;
  department: string;
  faculty: string;
  part?: {
    frame: string;
    role: string;
    subject: string;
    name: string;
    excludes?: readonly string[];
    sources: readonly unknown[];
  };
}

/**
 * A bundled programme. `renamedTo`: the family of the programme it continues as under a new name, where the successor's
 * Besonderer Teil keeps its students under it until a deadline (Biochemistry → Advanced Biochemistry): one family, two names.
 * A part of a degree made of parts (a Hauptfach, a Lehramt subject) is registered the same way, its `part` read from its file.
 */
/** A registry entry: the programme and the file `bundledCatalog` parses on first use. */
export type Bundled = Programme & { json: CatalogJson };

export const programme = (degree: Degree, json: CatalogJson, renamedTo?: string): Bundled => {
  const po = studyRulesOf(json.id)?.po;
  // All three are build-time facts the tests check (catalogs.test, regulations.test): a failure is a programming error.
  if (!po) throw new Error(`No rules for ${json.id}`);
  if (!isFaculty(json.faculty)) throw new Error(`Unknown faculty ${json.faculty} in ${json.id}`);
  const part = json.part;
  if (part && !(PART_ROLES as readonly string[]).includes(part.role))
    throw new Error(`Unknown part role ${part.role} in ${json.id}`);
  return {
    id: json.id,
    name: json.programme,
    degree,
    department: json.department,
    faculty: json.faculty,
    family: renamedTo ?? json.id.replace(/-po\d{4}$/, ""),
    po,
    // The role is checked above and the sources by `parseCatalog` in the tests.
    ...(part ? { part: part as CatalogPart } : {}),
    json,
  };
};

const isFaculty = (value: string): value is Faculty => (FACULTIES as readonly string[]).includes(value);
