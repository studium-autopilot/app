/**
 * The rules of the Institut für Sportwissenschaft's Lehramt subject Sport over the whole study, next to its part catalogs: B.Ed.
 * under the Besondere Teile of 2015 (until 31.03.2031) and 2026, M.Ed. under that of 2018, each under the general part of its
 * degree. The Sporteignungsprüfung comes before admission and is no rule of the study. Read 13.12.2026 in the cumulated ordinances
 * of 05.08.2026; each value with its paragraph and page. In the text of the BT of 2026 the paragraphs from the thesis admission on
 * are numbered one higher than in its table of contents (§ 7 there is § 6 in the table); the citations follow the text.
 */
import { atBed, atMed } from "../lehramtSources";
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const DEPT =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/sportwissenschaft/studium/studiengaenge/lehramt-bed-med/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const BT_2015 = ordinance("BT B.Ed. Sport 2015", 2015);
const BT_2015_AMENDED: RuleSource = {
  doc: "BT B.Ed. Sport 2015 (Änderung)",
  page: "AmtlBek 19/2020, S. 362",
  kind: "ordinance",
  url: `${AMTLBEK}2020/`,
};
const BT_2026 = ordinance("BT B.Ed. Sport 2026", 2026);
const BT_MED = ordinance("BT M.Ed. Sport 2018", 2018);
const BT_IV: RuleSource = {
  doc: "BT IV B.Ed. (Vorleistungen Masterstudium)",
  ref: "§ 1 Abs. 2",
  page: "AmtlBek 19/2020, S. 366",
  kind: "ordinance",
  url: `${AMTLBEK}2020/`,
};
const DEPARTMENT: RuleSource = {
  doc: "Institut für Sportwissenschaft, Lehramt B.Ed./M.Ed.: Prüfungsordnungen und Modulhandbücher",
  kind: "office",
  url: DEPT,
};

const BED_EXAMS = { studySemester: 12, sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")] };
const THESIS_BED = atBed("§ 15 Nr. 3");
const FACHNOTE = "Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne die Abschlussarbeit";
const VORLEISTUNGEN =
  "zusammen mit dem anderen Fach und den Bildungswissenschaften, ab 150 CP: SPW-ME-1 bis SPW-ME-5 des M.Ed.";

export const SPORTWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-sport-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_2026, ref: "§ 10 S. 2", page: "S. 34" }],
    },
    procedure: "bed2015",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Sport: SPW-BE-0, SPW-BE-1, SPW-BE-2, SPW-BE-4, SPW-BE-11",
        ects: null,
        sources: [{ ...BT_2026, ref: "§ 7", page: "S. 33 f." }, THESIS_BED],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: FACHNOTE,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_2026, ref: "§ 9", page: "S. 34" }, atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 24,
      wording: VORLEISTUNGEN,
      sources: [{ ...BT_2026, ref: "§ 3 Abs. 3", page: "S. 32" }, BT_IV],
    },
  },
  {
    catalogId: "bed-sport-po2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: "2031-03-31",
      sources: [{ ...BT_2026, ref: "§ 10 S. 3-5", page: "S. 34" }, DEPARTMENT],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        sources: [{ ...BT_2026, ref: "§ 10 S. 3-7", page: "S. 34" }],
      },
    },
    procedure: "bed2015",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Sport: SPW-BE15-1, SPW-BE15-2, SPW-BE-4, SPW-BE-11",
        ects: null,
        sources: [{ ...BT_2015, ref: "§ 6", page: "S. 593" }, THESIS_BED],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: FACHNOTE,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_2015, ref: "§ 8", page: "S. 593" }, atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 24,
      wording: VORLEISTUNGEN,
      sources: [{ ...BT_2015_AMENDED, ref: "§ 3 Abs. 3 (neu)" }, BT_IV],
    },
  },
  {
    catalogId: "med-sport-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: null, sources: [{ ...BT_MED, ref: "§ 9 S. 2", page: "S. 949" }] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Sport: SPW-ME-5 und das bestandene Schulpraxissemester",
        ects: null,
        sources: [{ ...BT_MED, ref: "§ 6", page: "S. 948" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: FACHNOTE,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED, ref: "§ 8", page: "S. 949" }, atMed("§ 14 Abs. 2"), atMed("§ 14 Abs. 3 S. 2")],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] },
  },
];
