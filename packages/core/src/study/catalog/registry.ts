/**
 * The programmes the app knows, each with its bundled catalog. The profile keeps the student's programme id; a profile without
 * one (every profile from before the choice existed) is EcoBA, the programme the app started with. Ids name the version of the
 * regulations (`-po2023`) and are never reused or removed: new regulations get a new id next to the old one.
 */
import baComputerlinguistik from "../../../data/catalogs/ba-computerlinguistik-po2014.json";
import baErziehungswissenschaft from "../../../data/catalogs/ba-erziehungswissenschaft-po2018.json";
import baSozialeArbeit from "../../../data/catalogs/ba-soziale-arbeit-und-weiterbildung-po2026.json";
import bedWiwi from "../../../data/catalogs/bed-wiwi-po2015.json";
import bscBiochemie2014 from "../../../data/catalogs/bsc-biochemie-po2014.json";
import bscBioinformatik from "../../../data/catalogs/bsc-bioinformatik-po2021.json";
import bscBiologie from "../../../data/catalogs/bsc-biologie-po2024.json";
import bscChemie2014 from "../../../data/catalogs/bsc-chemie-po2014.json";
import bscChemie2025 from "../../../data/catalogs/bsc-chemie-po2025.json";
import bscGeographie from "../../../data/catalogs/bsc-geographie-po2021.json";
import bscIba from "../../../data/catalogs/bsc-iba-po2023.json";
import bscIe from "../../../data/catalogs/bsc-ie-po2023.json";
import bscInformatik from "../../../data/catalogs/bsc-informatik-po2021.json";
import bscKognitionswissenschaft from "../../../data/catalogs/bsc-kognitionswissenschaft-po2022.json";
import bscMedieninformatik from "../../../data/catalogs/bsc-medieninformatik-po2021.json";
import bscPhysik2013 from "../../../data/catalogs/bsc-physik-po2013.json";
import bscPhysik2022 from "../../../data/catalogs/bsc-physik-po2022.json";
import bscPsy2021 from "../../../data/catalogs/bsc-psychologie-po2021.json";
import bscPsy2026 from "../../../data/catalogs/bsc-psychologie-po2026.json";
import bscPsyPoly2021 from "../../../data/catalogs/bsc-psychologie-polyvalent-po2021.json";
import bscPsyPoly2026 from "../../../data/catalogs/bsc-psychologie-polyvalent-po2026.json";
import ecoba from "../../../data/catalogs/ecoba-po2023.json";
import maComputerlinguistik from "../../../data/catalogs/ma-computerlinguistik-po2013.json";
import maEkw from "../../../data/catalogs/ma-empirische-kulturwissenschaft-po2024.json";
import maPeaceResearch from "../../../data/catalogs/ma-peace-research-and-international-relations-po2024.json";
import maPublicPolicy from "../../../data/catalogs/ma-public-policy-and-social-change-po2022.json";
import medWiwi from "../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import mscAccounting from "../../../data/catalogs/msc-accounting-and-finance-po2023.json";
import mscAdvancedBiochemistry from "../../../data/catalogs/msc-advanced-biochemistry-po2026.json";
import mscBiochemistry2012 from "../../../data/catalogs/msc-biochemistry-po2012.json";
import mscBee from "../../../data/catalogs/msc-biodiversity-ecology-and-evolution-po2024.json";
import mscBioinformatik from "../../../data/catalogs/msc-bioinformatik-po2021.json";
import mscCib from "../../../data/catalogs/msc-cellular-and-immunological-biosciences-po2024.json";
import mscDataScience from "../../../data/catalogs/msc-data-science-in-business-and-economics-po2023.json";
import mscEconomicsFinance from "../../../data/catalogs/msc-economics-and-finance-po2023.json";
import mscEconomics from "../../../data/catalogs/msc-economics-po2023.json";
import mscEuropeanEconomics from "../../../data/catalogs/msc-european-economics-po2023.json";
import mscEuropeanManagement from "../../../data/catalogs/msc-european-management-po2023.json";
import mscGeneralManagement from "../../../data/catalogs/msc-general-management-po2023.json";
import mscInformatik from "../../../data/catalogs/msc-informatik-po2021.json";
import mscInternationalBusiness from "../../../data/catalogs/msc-international-business-po2023.json";
import mscKlipp from "../../../data/catalogs/msc-klinische-psychologie-und-psychotherapie-po2023.json";
import mscMachineLearning from "../../../data/catalogs/msc-machine-learning-po2021.json";
import mscManagementEconomics from "../../../data/catalogs/msc-management-and-economics-po2023.json";
import mscMib from "../../../data/catalogs/msc-microbiology-and-infection-biology-po2024.json";
import mscPhysik from "../../../data/catalogs/msc-physik-po2025.json";
import mscPsy2021 from "../../../data/catalogs/msc-psychologie-po2021.json";
import mscPsy2024 from "../../../data/catalogs/msc-psychologie-po2024.json";
import mscQds from "../../../data/catalogs/msc-quantitative-data-science-methods-po2023.json";
import nfBwl from "../../../data/catalogs/nf-bwl-po2023.json";
import nfVwl from "../../../data/catalogs/nf-vwl-po2023.json";
import shortNames from "../../../data/short-names.json";
import type { StudyProfile } from "../profile";
import { studyRulesOf } from "../regulations/registry";
import type { PoValidity } from "../regulations/types";
import { FACULTIES, PART_ROLES, type CatalogPart, type Faculty, type ProgrammeCatalog } from "../rules/types";
import { parseCatalog } from "./load";
import { OTHER_CATALOG_SOURCE, OTHER_PROGRAMME } from "./other";

export type ProgrammeId = string;
/** How the picker groups programmes: Lehramt (`teaching`) is B.Ed. and M.Ed., `minor` a Nebenfach of a Bachelor. */
export type Degree = "bachelor" | "master" | "teaching" | "minor";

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

export const DEFAULT_PROGRAMME: ProgrammeId = "ecoba-po2023";

interface CatalogJson {
  id: string;
  programme: string;
  department: string;
  faculty: string;
  part?: { frame: string; role: string; subject: string; name: string; excludes?: readonly string[]; sources: readonly unknown[] };
}

/**
 * A bundled programme. `renamedTo`: the family of the programme it continues as under a new name, where the successor's
 * Besonderer Teil keeps its students under it until a deadline (Biochemistry → Advanced Biochemistry): one family, two names.
 * A part of a degree made of parts (a Hauptfach, a Lehramt subject) is registered the same way, its `part` read from its file.
 */
const programme = (degree: Degree, json: CatalogJson, renamedTo?: string) => {
  const po = studyRulesOf(json.id)?.po;
  // All three are build-time facts the tests check (catalogs.test, regulations.test): a failure is a programming error.
  if (!po) throw new Error(`No rules for ${json.id}`);
  if (!isFaculty(json.faculty)) throw new Error(`Unknown faculty ${json.faculty} in ${json.id}`);
  const part = json.part;
  if (part && !(PART_ROLES as readonly string[]).includes(part.role)) throw new Error(`Unknown part role ${part.role} in ${json.id}`);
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

// In picker order: by degree, then by name.
const BUNDLED = [
  programme("bachelor", baComputerlinguistik),
  // Renamed with PO 2026, which keeps its students under PO 2018 until 31.03.2030 (BT SAW § 14 S. 3).
  programme("bachelor", baErziehungswissenschaft, "ba-soziale-arbeit-und-weiterbildung"),
  programme("bachelor", baSozialeArbeit),
  programme("bachelor", bscBiochemie2014),
  programme("bachelor", bscBioinformatik),
  programme("bachelor", bscBiologie),
  programme("bachelor", bscChemie2025),
  programme("bachelor", bscChemie2014),
  programme("bachelor", ecoba),
  programme("bachelor", bscGeographie),
  programme("bachelor", bscInformatik),
  programme("bachelor", bscIba),
  programme("bachelor", bscIe),
  programme("bachelor", bscKognitionswissenschaft),
  programme("bachelor", bscMedieninformatik),
  programme("bachelor", bscPhysik2022),
  programme("bachelor", bscPhysik2013),
  programme("bachelor", bscPsy2026),
  programme("bachelor", bscPsy2021),
  programme("bachelor", bscPsyPoly2026),
  programme("bachelor", bscPsyPoly2021),
  programme("master", maComputerlinguistik),
  programme("master", maEkw),
  programme("master", maPeaceResearch),
  programme("master", mscAccounting),
  programme("master", mscAdvancedBiochemistry),
  // Renamed with PO 2026, which keeps its students under PO 2012 until 31.03.2030 (BT Advanced Biochemistry § 15 S. 3).
  programme("master", mscBiochemistry2012, "msc-advanced-biochemistry"),
  programme("master", mscBee),
  programme("master", mscBioinformatik),
  programme("master", mscCib),
  programme("master", mscDataScience),
  programme("master", mscEconomics),
  programme("master", mscEconomicsFinance),
  programme("master", mscEuropeanEconomics),
  programme("master", mscEuropeanManagement),
  programme("master", mscGeneralManagement),
  programme("master", mscInformatik),
  programme("master", mscInternationalBusiness),
  programme("master", mscMachineLearning),
  programme("master", mscManagementEconomics),
  programme("master", mscMib),
  programme("master", mscPhysik),
  programme("master", mscPsy2024),
  programme("master", mscPsy2021),
  programme("master", mscKlipp),
  programme("master", mscQds),
  programme("master", maPublicPolicy),
  programme("teaching", bedWiwi),
  programme("teaching", medWiwi),
  programme("minor", nfBwl),
  programme("minor", nfVwl),
];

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
