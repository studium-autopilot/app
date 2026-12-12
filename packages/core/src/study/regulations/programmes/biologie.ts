/**
 * The rules of the Fachbereich Biologie's programmes over the whole study, next to their catalogs: the B.Sc. Biologie and the three
 * English-taught Masters of the 2024 reform (CIB, MIB, BEE). Taken from the Besondere Teile (AmtlBek 2024 Nr. 3) and the
 * Rahmenordnungen 2021, each with its paragraph and page; what no source says is null, never another programme's value. No
 * department page sets a thesis topic round or an exchange application date, so those are null. `cut` is null as for every
 * Rahmenordnung programme (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "../types";

const SATZUNGEN = "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";
const SATZUNGEN_EN = "https://uni-tuebingen.de/en/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";
const AMTLBEK_2021 = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";

const BRPO = { doc: "BRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };
const MRPO = { doc: "MRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };
const BT_BIO = { doc: "BT B.Sc. Biologie 2024", kind: "ordinance" as const, url: `${SATZUNGEN}biologie-bsc/` };
const BT_CIB = {
  doc: "BT M.Sc. Cellular and Immunological Biosciences 2024",
  kind: "ordinance" as const,
  url: `${SATZUNGEN_EN}cellular-and-immunological-biosciences-from-single-cells-to-plants-animals-and-humans-msc/`,
};
const BT_MIB = { doc: "BT M.Sc. Microbiology and Infection Biology 2024", kind: "ordinance" as const, url: `${SATZUNGEN_EN}microbiology-and-infection-biology/` };
const BT_BEE = { doc: "BT M.Sc. Biodiversity, Ecology and Evolution 2024", kind: "ordinance" as const, url: `${SATZUNGEN_EN}biodiversity-ecology-and-evolution-msc/` };

/** The three Masters share their Besondere Teil's wording paragraph for paragraph; only the pages and the thesis admission differ. */
interface MasterPages {
  additional: string;
  thesis: string;
  deadline: string;
  grade: string;
  po: string;
}

function bioMaster(
  catalogId: string,
  bt: typeof BT_CIB,
  pages: MasterPages,
  admission: { wording: string; ects: number },
  grade: string,
): StudyRules {
  return {
    catalogId,
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...bt, ref: "§ 14 S. 2", page: pages.po }] },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 8, sources: [{ ...bt, ref: "§ 12 S. 1", page: pages.deadline }, { ...bt, ref: "§ 12 S. 2", page: pages.deadline }] },
    trackChoice: null,
    thesis: { admission: { ...admission, sources: [{ ...bt, ref: "§ 11", page: pages.thesis }] }, allocation: null },
    abroadApplication: null,
    grade: {
      wording: grade,
      decimals: 2,
      cut: null,
      sources: [{ ...bt, ref: "§ 13", page: pages.grade }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }],
    },
    additional: { maxEcts: 30, wording: "nur Module des Studiengangs", sources: [{ ...bt, ref: "§ 3 Abs. 3", page: pages.additional }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  };
}

const RESEARCH_ADMISSION = { wording: "Mindestens 60 CP, darunter Research Module 1 oder Research Module 2", ects: 60 };
const ISA_GRADE = "Schnitt aller benoteten Module nach CP gewichtet, ohne die Interdisciplinary Study Area; die Master's Thesis zählt doppelt";

export const BIOLOGIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-biologie-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...BT_BIO, ref: "§ 17 S. 2", page: "S. 49" }] },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 9, sources: [{ ...BT_BIO, ref: "§ 14 S. 1", page: "S. 49" }, { ...BT_BIO, ref: "§ 14 S. 2", page: "S. 49" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die CP aller Module, die die Modultabelle bis einschließlich zum 4. Fachsemester vorsieht, und das Projektmodul",
        ects: null,
        sources: [{ ...BT_BIO, ref: "§ 12", page: "S. 48" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet; Biochemie, Chemie, Mathematik und Physik zählen mit dem halben Gewicht",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_BIO, ref: "§ 16", page: "S. 49" }, { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" }],
    },
    additional: { maxEcts: 30, sources: [{ ...BT_BIO, ref: "§ 2 Abs. 3", page: "S. 45" }, { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" }] },
  },
  bioMaster(
    "msc-cellular-and-immunological-biosciences-po2024",
    BT_CIB,
    { additional: "S. 62", thesis: "S. 64", deadline: "S. 64", grade: "S. 64", po: "S. 65" },
    RESEARCH_ADMISSION,
    ISA_GRADE,
  ),
  bioMaster(
    "msc-microbiology-and-infection-biology-po2024",
    BT_MIB,
    { additional: "S. 68", thesis: "S. 70", deadline: "S. 70", grade: "S. 70", po: "S. 71" },
    RESEARCH_ADMISSION,
    ISA_GRADE,
  ),
  bioMaster(
    "msc-biodiversity-ecology-and-evolution-po2024",
    BT_BEE,
    { additional: "S. 56", thesis: "S. 58", deadline: "S. 58", grade: "S. 58", po: "S. 58" },
    { wording: "Mindestens 60 CP", ects: 60 },
    "Schnitt aller benoteten Module nach CP gewichtet; die Master's Thesis zählt doppelt",
  ),
];
