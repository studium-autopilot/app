/**
 * The rules of the Fachbereich Informatik's programmes (Mathematisch-Naturwissenschaftliche Fakultät) over the whole study, from
 * their Besondere Teile in the university's Amtliche Bekanntmachungen, each with its paragraph and page (the M.Sc.
 * Kognitionswissenschaft's in `kognitionswissenschaftMaster.ts`). Exams follow BRPO/MRPO/KRPO 2021 with the department's certificate deadline (`-informatik`: three working days after the exam, from its Anmeldemodalitäten
 * leaflet). No source in the app dates a thesis topic round or an Erasmus application for them, so those are null. Every Besonderer
 * Teil here cuts the Gesamtnote after the first decimal ("alle weiteren Nachkommastellen werden ohne Rundung gestrichen"), which
 * `decimals` and `cut` carry; `wording` keeps the ordinance's own words for what the app has no field for.
 */
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const bt = (doc: string, year: number): RuleSource => ({ doc, kind: "ordinance", url: `${AMTLBEK}${year}/` });
const BT_INFO = bt("BT B.Sc. Informatik 2021", 2021);
const BT_MEDIEN = bt("BT B.Sc. Medieninformatik 2021", 2021);
const BT_BIO = bt("BT B.Sc. Bioinformatik 2021", 2021);
const BT_MEDIZIN = bt("BT B.Sc. Medizininformatik 2021", 2021);
const BT_KOGWIS = bt("BT B.Sc. Kognitionswissenschaft 2022", 2022);
const BT_INFO_MA = bt("BT M.Sc. Informatik 2021", 2021);
const BT_MEDIEN_MA = bt("BT M.Sc. Medieninformatik 2021", 2021);
const BT_BIO_MA = bt("BT M.Sc. Bioinformatik 2021", 2021);
const BT_MEDIZIN_MA = bt("BT M.Sc. Medizininformatik 2021", 2021);
const BT_ML = bt("BT M.Sc. Machine Learning 2021", 2021);
const BT_NF = bt("BT Nebenfach Informatik 2021", 2021);

const GRADE = "Durchschnitt der nach CP gewichteten Noten aller benoteten Module";
/** The deadline paragraph's second sentence, in every Besonderer Teil here: "es sei denn, die Fristüberschreitung ist von der
 * oder dem Studierenden nicht zu vertreten". */
const NO_FAULT = "später, wer die Fristüberschreitung nicht zu vertreten hat";

/**
 * The four Bachelors of the shared handbook have the same Besonderer Teil apart from its pages and the thesis admission;
 * §§ 11 to 16 stand on one page in each, only Medizininformatik's § 16 on the next.
 */
function infoBachelor(
  catalogId: string,
  doc: RuleSource,
  pages: { s3: string; s11to16: string; s16?: string; s17: string },
  admission: string,
): StudyRules {
  return {
    catalogId,
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...doc, ref: "§ 17 S. 2", page: pages.s17 }] },
    procedure: "brpo2021-informatik",
    allExamsBy: {
      studySemester: 10,
      wording: NO_FAULT,
      sources: [
        { ...doc, ref: "§ 14 S. 1", page: pages.s11to16 },
        { ...doc, ref: "§ 14 S. 2", page: pages.s11to16 },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: { wording: admission, ects: 120, sources: [{ ...doc, ref: "§ 11", page: pages.s11to16 }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: GRADE,
      decimals: 1,
      cut: true,
      sources: [{ ...doc, ref: "§ 16", page: pages.s16 ?? pages.s11to16 }],
    },
    additional: {
      maxEcts: 30,
      wording: "nur aus den in § 5 Abs. 1 genannten Modulen des Studiengangs",
      sources: [{ ...doc, ref: "§ 3 Abs. 3", page: pages.s3 }],
    },
  };
}

type MasterParagraphs = Record<"s3" | "s11" | "s14" | "s16" | "s17", string>;
const MASTER_REFS: MasterParagraphs = { s3: "§ 3 Abs. 3", s11: "§ 11", s14: "§ 14", s16: "§ 16", s17: "§ 17 S. 2" };

/** The Masters' Besondere Teile: the same rules on their own pages; Machine Learning's are numbered one lower from § 10 on. */
function infoMaster(
  catalogId: string,
  doc: RuleSource,
  refs: MasterParagraphs,
  pages: MasterParagraphs,
  ects: number,
  grade = GRADE,
): StudyRules {
  return {
    catalogId,
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...doc, ref: refs.s17, page: pages.s17 }] },
    procedure: "mrpo2021-informatik",
    allExamsBy: {
      studySemester: 7,
      wording: NO_FAULT,
      sources: [
        { ...doc, ref: `${refs.s14} S. 1`, page: pages.s14 },
        { ...doc, ref: `${refs.s14} S. 2`, page: pages.s14 },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: `Module im Umfang von zusammen mindestens ${ects} CP`,
        ects,
        sources: [{ ...doc, ref: refs.s11, page: pages.s11 }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: grade, decimals: 1, cut: true, sources: [{ ...doc, ref: refs.s16, page: pages.s16 }] },
    additional: {
      maxEcts: 30,
      wording: "nur aus den in § 5 Abs. 1 genannten Modulen des Studiengangs",
      sources: [{ ...doc, ref: refs.s3, page: pages.s3 }],
    },
  };
}

export const INFORMATIK_RULES: readonly StudyRules[] = [
  infoBachelor(
    "bsc-informatik-po2021",
    BT_INFO,
    { s3: "S. 294", s11to16: "S. 297", s17: "S. 298" },
    "Module im Umfang von zusammen mindestens 120 CP (davon 108 CP der Pflichtmodule)",
  ),
  infoBachelor(
    "bsc-medieninformatik-po2021",
    BT_MEDIEN,
    { s3: "S. 300", s11to16: "S. 303", s17: "S. 304" },
    "Module im Umfang von zusammen mindestens 120 CP (davon 111 CP der Pflichtmodule)",
  ),
  infoBachelor(
    "bsc-bioinformatik-po2021",
    BT_BIO,
    { s3: "S. 306", s11to16: "S. 309", s17: "S. 310" },
    "Pflichtmodule im Umfang von zusammen mindestens 120 CP",
  ),
  infoBachelor(
    "bsc-medizininformatik-po2021",
    BT_MEDIZIN,
    { s3: "S. 312", s11to16: "S. 315", s16: "S. 316", s17: "S. 316" },
    "Module im Umfang von zusammen mindestens 120 CP (davon 108 CP der Pflichtmodule)",
  ),
  {
    catalogId: "bsc-kognitionswissenschaft-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: null,
      sources: [{ ...BT_KOGWIS, ref: "§ 14 S. 2", page: "S. 260" }],
    },
    procedure: "brpo2021-informatik",
    allExamsBy: {
      studySemester: 10,
      wording: NO_FAULT,
      sources: [
        { ...BT_KOGWIS, ref: "§ 12 S. 1", page: "S. 259" },
        { ...BT_KOGWIS, ref: "§ 12 S. 2", page: "S. 259" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Module im Umfang von zusammen mindestens 120 CP",
        ects: 120,
        sources: [{ ...BT_KOGWIS, ref: "§ 10", page: "S. 259" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: `${GRADE}; KOGM3230 und KOÜBK3610 zählen nicht`,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_KOGWIS, ref: "§ 13", page: "S. 259" }],
    },
    additional: {
      maxEcts: 30,
      wording: "nur aus den in § 4 Abs. 1 genannten Modulen des Studiengangs",
      sources: [{ ...BT_KOGWIS, ref: "§ 2 Abs. 3", page: "S. 256" }],
    },
  },
  // The Informatik, Bioinformatik and Medizininformatik Masters' track (Fokus or Basismodule; Variante A, B or C) is set at admission.
  infoMaster(
    "msc-informatik-po2021",
    BT_INFO_MA,
    MASTER_REFS,
    { s3: "S. 336", s11: "S. 338", s14: "S. 339", s16: "S. 339", s17: "S. 339" },
    45,
  ),
  infoMaster(
    "msc-medieninformatik-po2021",
    BT_MEDIEN_MA,
    MASTER_REFS,
    { s3: "S. 328", s11: "S. 332", s14: "S. 332", s16: "S. 333", s17: "S. 333" },
    45,
  ),
  infoMaster(
    "msc-medizininformatik-po2021",
    BT_MEDIZIN_MA,
    MASTER_REFS,
    { s3: "S. 357", s11: "S. 360", s14: "S. 361", s16: "S. 361", s17: "S. 361" },
    45,
  ),
  infoMaster(
    "msc-bioinformatik-po2021",
    BT_BIO_MA,
    MASTER_REFS,
    { s3: "S. 365", s11: "S. 368 f.", s14: "S. 369", s16: "S. 369", s17: "S. 369" },
    45,
  ),
  infoMaster(
    "msc-machine-learning-po2021",
    BT_ML,
    { s3: "§ 3 Abs. 3", s11: "§ 10", s14: "§ 13", s16: "§ 15", s17: "§ 16 S. 2" },
    { s3: "S. 349", s11: "S. 352", s14: "S. 352", s16: "S. 352 f.", s17: "S. 353" },
    30,
    `${GRADE}; der Studienbereich Expanded Perspectives zählt nicht`,
  ),
  {
    catalogId: "nf-informatik-po2021",
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: null,
      sources: [{ ...BT_NF, ref: "§ 12 S. 2", page: "S. 320" }],
    },
    procedure: "krpo2021-informatik",
    allExamsBy: {
      studySemester: 10,
      wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später",
      sources: [{ ...BT_NF, ref: "§ 10", page: "S. 320" }],
    },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Durchschnitt der nach CP gewichteten Noten aller benoteten Module des Nebenfachs",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_NF, ref: "§ 11", page: "S. 320" }],
    },
    additional: {
      maxEcts: 30,
      wording: "nur aus den Modulen des Nebenfachs",
      sources: [{ ...BT_NF, ref: "§ 3 Abs. 3", page: "S. 318" }],
    },
  },
];
