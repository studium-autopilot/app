/**
 * The rules of the Fachbereich Informatik's programmes (Mathematisch-Naturwissenschaftliche Fakultät) over the whole study, from
 * their Besondere Teile in the university's Amtliche Bekanntmachungen, each with its paragraph and page. No source in the app
 * dates a thesis topic round or an Erasmus application for them, so those are null. Every Besonderer Teil here cuts the
 * Gesamtnote after the first decimal ("alle weiteren Nachkommastellen werden ohne Rundung gestrichen").
 */
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const bt = (doc: string, year: number): RuleSource => ({ doc, kind: "ordinance", url: `${AMTLBEK}${year}/` });
const BT_INFO = bt("BT B.Sc. Informatik 2021", 2021);
const BT_MEDIEN = bt("BT B.Sc. Medieninformatik 2021", 2021);
const BT_BIO = bt("BT B.Sc. Bioinformatik 2021", 2021);
const BT_KOGWIS = bt("BT B.Sc. Kognitionswissenschaft 2022", 2022);

const GRADE = "Schnitt aller benoteten Module nach CP gewichtet";
const CUT = "eine Nachkommastelle, weitere Stellen gestrichen";

/**
 * The three Bachelors of the shared handbook have the same Besonderer Teil apart from its pages and the thesis admission;
 * §§ 11 to 16 stand on one page in each.
 */
function infoBachelor(catalogId: string, doc: RuleSource, pages: { s3: string; s11to16: string; s17: string }, admission: string): StudyRules {
  return {
    catalogId,
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...doc, ref: "§ 17 S. 2", page: pages.s17 }] },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 10, sources: [{ ...doc, ref: "§ 14", page: pages.s11to16 }] },
    trackChoice: null,
    thesis: { admission: { wording: admission, ects: 120, sources: [{ ...doc, ref: "§ 11", page: pages.s11to16 }] }, allocation: null },
    abroadApplication: null,
    grade: { wording: `${GRADE}; ${CUT}`, decimals: 1, cut: true, sources: [{ ...doc, ref: "§ 16", page: pages.s11to16 }] },
    additional: { maxEcts: 30, wording: "nur Module aus § 5 Abs. 1", sources: [{ ...doc, ref: "§ 3 Abs. 3", page: pages.s3 }] },
  };
}

export const INFORMATIK_RULES: readonly StudyRules[] = [
  infoBachelor("bsc-informatik-po2021", BT_INFO, { s3: "S. 294", s11to16: "S. 297", s17: "S. 298" },
    "Module im Umfang von mindestens 120 CP, davon 108 CP aus Pflichtmodulen"),
  infoBachelor("bsc-medieninformatik-po2021", BT_MEDIEN, { s3: "S. 300", s11to16: "S. 303", s17: "S. 304" },
    "Module im Umfang von mindestens 120 CP, davon 111 CP aus Pflichtmodulen"),
  infoBachelor("bsc-bioinformatik-po2021", BT_BIO, { s3: "S. 306", s11to16: "S. 309", s17: "S. 310" },
    "Pflichtmodule im Umfang von mindestens 120 CP"),
  {
    catalogId: "bsc-kognitionswissenschaft-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_KOGWIS, ref: "§ 14 S. 2", page: "S. 260" }] },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 10, sources: [{ ...BT_KOGWIS, ref: "§ 12", page: "S. 259" }] },
    trackChoice: null,
    thesis: { admission: { wording: "Module im Umfang von mindestens 120 CP", ects: 120, sources: [{ ...BT_KOGWIS, ref: "§ 10", page: "S. 259" }] }, allocation: null },
    abroadApplication: null,
    grade: { wording: `${GRADE}, ohne KOGM3230 und KOÜBK3610; ${CUT}`, decimals: 1, cut: true, sources: [{ ...BT_KOGWIS, ref: "§ 13", page: "S. 259" }] },
    additional: { maxEcts: 30, wording: "nur Module aus § 4 Abs. 1", sources: [{ ...BT_KOGWIS, ref: "§ 2 Abs. 3", page: "S. 256" }] },
  },
];
