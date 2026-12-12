/**
 * The rules of the Fachbereich Informatik's programmes (Mathematisch-Naturwissenschaftliche Fakultät) over the whole study, from
 * their Besondere Teile in the university's Amtliche Bekanntmachungen, each with its paragraph and page. No source in the app
 * dates a thesis topic round or an Erasmus application for them, so those are null. Every Besonderer Teil here cuts the
 * Gesamtnote after the first decimal ("alle weiteren Nachkommastellen werden ohne Rundung gestrichen"), which `decimals` and
 * `cut` carry; `wording` keeps the ordinance's own words for what the app has no field for.
 */
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const bt = (doc: string, year: number): RuleSource => ({ doc, kind: "ordinance", url: `${AMTLBEK}${year}/` });
const BT_INFO = bt("BT B.Sc. Informatik 2021", 2021);
const BT_MEDIEN = bt("BT B.Sc. Medieninformatik 2021", 2021);
const BT_BIO = bt("BT B.Sc. Bioinformatik 2021", 2021);
const BT_KOGWIS = bt("BT B.Sc. Kognitionswissenschaft 2022", 2022);

const GRADE = "Durchschnitt der nach CP gewichteten Noten aller benoteten Module";
/** The deadline paragraph's second sentence, in every Besonderer Teil here: "es sei denn, die Fristüberschreitung ist von der
 * oder dem Studierenden nicht zu vertreten". */
const NO_FAULT = "später, wer die Fristüberschreitung nicht zu vertreten hat";

/**
 * The three Bachelors of the shared handbook have the same Besonderer Teil apart from its pages and the thesis admission;
 * §§ 11 to 16 stand on one page in each.
 */
function infoBachelor(catalogId: string, doc: RuleSource, pages: { s3: string; s11to16: string; s17: string }, admission: string): StudyRules {
  return {
    catalogId,
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...doc, ref: "§ 17 S. 2", page: pages.s17 }] },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 10, wording: NO_FAULT, sources: [{ ...doc, ref: "§ 14 S. 1", page: pages.s11to16 }, { ...doc, ref: "§ 14 S. 2", page: pages.s11to16 }] },
    trackChoice: null,
    thesis: { admission: { wording: admission, ects: 120, sources: [{ ...doc, ref: "§ 11", page: pages.s11to16 }] }, allocation: null },
    abroadApplication: null,
    grade: { wording: GRADE, decimals: 1, cut: true, sources: [{ ...doc, ref: "§ 16", page: pages.s11to16 }] },
    additional: { maxEcts: 30, wording: "nur aus den in § 5 Abs. 1 genannten Modulen des Studiengangs", sources: [{ ...doc, ref: "§ 3 Abs. 3", page: pages.s3 }] },
  };
}

export const INFORMATIK_RULES: readonly StudyRules[] = [
  infoBachelor("bsc-informatik-po2021", BT_INFO, { s3: "S. 294", s11to16: "S. 297", s17: "S. 298" },
    "Module im Umfang von zusammen mindestens 120 CP (davon 108 CP der Pflichtmodule)"),
  infoBachelor("bsc-medieninformatik-po2021", BT_MEDIEN, { s3: "S. 300", s11to16: "S. 303", s17: "S. 304" },
    "Module im Umfang von zusammen mindestens 120 CP (davon 111 CP der Pflichtmodule)"),
  infoBachelor("bsc-bioinformatik-po2021", BT_BIO, { s3: "S. 306", s11to16: "S. 309", s17: "S. 310" },
    "Pflichtmodule im Umfang von zusammen mindestens 120 CP"),
  {
    catalogId: "bsc-kognitionswissenschaft-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_KOGWIS, ref: "§ 14 S. 2", page: "S. 260" }] },
    procedure: "brpo2021-uni",
    allExamsBy: {
      studySemester: 10,
      wording: NO_FAULT,
      sources: [{ ...BT_KOGWIS, ref: "§ 12 S. 1", page: "S. 259" }, { ...BT_KOGWIS, ref: "§ 12 S. 2", page: "S. 259" }],
    },
    trackChoice: null,
    thesis: { admission: { wording: "Module im Umfang von zusammen mindestens 120 CP", ects: 120, sources: [{ ...BT_KOGWIS, ref: "§ 10", page: "S. 259" }] }, allocation: null },
    abroadApplication: null,
    grade: { wording: `${GRADE}; KOGM3230 und KOÜBK3610 zählen nicht`, decimals: 1, cut: true, sources: [{ ...BT_KOGWIS, ref: "§ 13", page: "S. 259" }] },
    additional: { maxEcts: 30, wording: "nur aus den in § 4 Abs. 1 genannten Modulen des Studiengangs", sources: [{ ...BT_KOGWIS, ref: "§ 2 Abs. 3", page: "S. 256" }] },
  },
];
