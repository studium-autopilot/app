/**
 * The rules of the Fachbereich Biologie's programmes over the whole study, next to their catalogs: the B.Sc. Biologie and the four
 * English-taught Masters of the 2024 reform (CIB, MIB, BEE, Neurobiology), and the Lehramt subject Biologie (B.Ed. PO 2024 and PO 2015, M.Ed.
 * PO 2024, each under the general part of its degree with the department's certificate deadline `-biologie`: three working days,
 * from its FAQ Studium allgemein). Taken from the Besondere Teile (AmtlBek 2024 Nr. 3) and the Rahmenordnungen 2021, each with its
 * paragraph and page; what no source says is null, never another programme's value. No department page sets a thesis topic round or
 * an exchange application date, so those are null. `cut` is null as for every Rahmenordnung programme (§ 35 cites § 19 Abs. 3 Satz
 * 2, not Satz 3).
 */
import { atBed, atMed } from "../lehramtSources";
import type { StudyRules } from "../types";

const SATZUNGEN =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";
const SATZUNGEN_EN =
  "https://uni-tuebingen.de/en/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";
const AMTLBEK_2021 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const AT_BED_2020 = ordinance("AT B.Ed. (Änderung 2020)", 2020);
const BT_BED_BIO = ordinance("BT B.Ed. Biologie 2015", 2015);
const BT_BED_BIO_2020 = ordinance("BT B.Ed. Biologie (Änderung 2020)", 2020);
const BT_BED_BIO_2024 = ordinance("BT B.Ed. Biologie (Änderung 2024)", 2024);
const BT_MED_BIO = ordinance("BT M.Ed. Biologie 2018", 2018);
const BT_MED_BIO_2024 = ordinance("BT M.Ed. Biologie (Änderung 2024)", 2024);
const BED_EXAMS = { studySemester: 12, sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")] };
const BED_FACHNOTE = {
  wording: "Fachnote: Schnitt aller benoteten Module des Fachs nach ECTS gewichtet, ohne die Bachelorarbeit",
  decimals: 1,
  cut: true as const,
  sources: [{ ...BT_BED_BIO, ref: "§ 8", page: "S. 498" }, atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")],
};
const BRPO = { doc: "BRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };
const MRPO = { doc: "MRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };
const BT_BIO = { doc: "BT B.Sc. Biologie 2024", kind: "ordinance" as const, url: `${SATZUNGEN}biologie-bsc/` };
const BT_CIB = {
  doc: "BT M.Sc. Cellular and Immunological Biosciences 2024",
  kind: "ordinance" as const,
  url: `${SATZUNGEN_EN}cellular-and-immunological-biosciences-from-single-cells-to-plants-animals-and-humans-msc/`,
};
const BT_MIB = {
  doc: "BT M.Sc. Microbiology and Infection Biology 2024",
  kind: "ordinance" as const,
  url: `${SATZUNGEN_EN}microbiology-and-infection-biology/`,
};
const BT_BEE = {
  doc: "BT M.Sc. Biodiversity, Ecology and Evolution 2024",
  kind: "ordinance" as const,
  url: `${SATZUNGEN_EN}biodiversity-ecology-and-evolution-msc/`,
};

const BT_NEU = {
  doc: "BT M.Sc. Neurobiology 2024",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2024/`,
};

/** The four Masters share their Besondere Teil's wording paragraph for paragraph; only the pages and the thesis admission differ. */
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
    procedure: "mrpo2021-biologie",
    allExamsBy: {
      studySemester: 8,
      sources: [
        { ...bt, ref: "§ 12 S. 1", page: pages.deadline },
        { ...bt, ref: "§ 12 S. 2", page: pages.deadline },
      ],
    },
    trackChoice: null,
    thesis: { admission: { ...admission, sources: [{ ...bt, ref: "§ 11", page: pages.thesis }] }, allocation: null },
    abroadApplication: null,
    grade: {
      wording: grade,
      decimals: 2,
      cut: null,
      sources: [
        { ...bt, ref: "§ 13", page: pages.grade },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 30,
      wording: "nur Module des Studiengangs",
      sources: [
        { ...bt, ref: "§ 3 Abs. 3", page: pages.additional },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  };
}

const RESEARCH_ADMISSION = { wording: "Mindestens 60 CP, darunter Research Module 1 oder Research Module 2", ects: 60 };
const ISA_GRADE =
  "Schnitt aller benoteten Module nach CP gewichtet, ohne die Interdisciplinary Study Area; die Master's Thesis zählt doppelt";

export const BIOLOGIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-biologie-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...BT_BIO, ref: "§ 17 S. 2", page: "S. 49" }] },
    procedure: "brpo2021-biologie",
    allExamsBy: {
      studySemester: 9,
      sources: [
        { ...BT_BIO, ref: "§ 14 S. 1", page: "S. 49" },
        { ...BT_BIO, ref: "§ 14 S. 2", page: "S. 49" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Die CP aller Module, die die Modultabelle bis einschließlich zum 4. Fachsemester vorsieht, und das Projektmodul",
        ects: null,
        sources: [{ ...BT_BIO, ref: "§ 12", page: "S. 48" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Schnitt aller benoteten Module nach CP gewichtet; Biochemie, Chemie, Mathematik und Physik zählen mit dem halben Gewicht",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_BIO, ref: "§ 16", page: "S. 49" },
        { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_BIO, ref: "§ 2 Abs. 3", page: "S. 45" },
        { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" },
      ],
    },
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
  bioMaster(
    "msc-neurobiology-po2024",
    BT_NEU,
    { additional: "S. 73", thesis: "S. 76", deadline: "S. 76", grade: "S. 76", po: "S. 76" },
    { wording: "Mindestens 60 CP", ects: 60 },
    "Schnitt aller benoteten Module nach CP gewichtet; die Master's Thesis zählt doppelt",
  ),
  {
    catalogId: "bed-biologie-po2024",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [{ ...BT_BED_BIO_2024, ref: "Art. 5 S. 2", page: "S. 52" }],
    },
    procedure: "bed2015-biologie",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Biologie: mindestens 10 Module der Tabelle",
        ects: null,
        sources: [{ ...BT_BED_BIO_2024, ref: "Art. 4 (§ 6)", page: "S. 52" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: BED_FACHNOTE,
    additional: {
      maxEcts: 9,
      wording: "nur Module des M.Ed. vorab: Bio-BNE, Bio-FD3",
      sources: [
        { ...BT_BED_BIO_2024, ref: "Art. 2 (§ 3 Abs. 3)", page: "S. 51 f." },
        { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" },
      ],
    },
  },
  {
    catalogId: "bed-biologie-po2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: "2029-09-30",
      sources: [
        { ...BT_BED_BIO, ref: "§ 9", page: "S. 499" },
        { ...BT_BED_BIO_2024, ref: "Art. 5 S. 3", page: "S. 52" },
      ],
    },
    procedure: "bed2015-biologie",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Biologie: Bio101, Bio121, Bio104, Bio122, Bio111, Bio126, Bio125 und Bio127",
        ects: null,
        sources: [{ ...BT_BED_BIO, ref: "§ 6", page: "S. 498" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: BED_FACHNOTE,
    additional: {
      maxEcts: 13,
      wording: "nur Module des M.Ed. vorab: Bio147, Bio141",
      sources: [
        { ...BT_BED_BIO_2020, ref: "§ 3 Abs. 3 (neu)", page: "S. 322" },
        { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" },
      ],
    },
  },
  {
    catalogId: "med-biologie-po2024",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [{ ...BT_MED_BIO_2024, ref: "Art. 3 S. 2", page: "S. 79" }],
    },
    procedure: "med2018-biologie",
    allExamsBy: { studySemester: 8, sources: [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")] },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei einer Arbeit in Biologie: mindestens 2 von Bio-EXL, Bio-BNE, Bio-VTM und Bio-FD3 und das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED_BIO_2024, ref: "Art. 2 (§ 6)", page: "S. 78" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED_BIO, ref: "§ 8", page: "S. 828" }, atMed("§ 14 Abs. 2"), atMed("§ 14 Abs. 3 S. 2")],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] },
  },
];
