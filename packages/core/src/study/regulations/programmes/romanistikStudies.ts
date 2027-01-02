/**
 * The rules of the Romanisches Seminar's degrees without a second subject over the whole study: the B.A. Lateinamerikastudien
 * (BRPO 2021), the M.A. Cultures of the Global South and the M.A. Romanische Sprachwissenschaft (MRPO 2021), each from its
 * Besonderer Teil of 2022 with its paragraph and page (read 01.01.2027). None sets a semester for all exams. Both general parts
 * apply § 19 Abs. 3 S. 2 to the Gesamtnote, not the sentence with the cut, so every `cut` is null.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE } from "./philSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const BRPO = ordinance("BRPO 2021", 2021);
const LAM = ordinance("BT B.A. Lateinamerikastudien 2022", 2022);
const CGS = ordinance("BT M.A. Cultures of the Global South 2022", 2022);
const RSW = ordinance("BT M.A. Romanische Sprachwissenschaft 2022", 2022);

export const ROMANISTIK_STUDIES_RULES: readonly StudyRules[] = [
  {
    catalogId: "ba-lateinamerikastudien-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...LAM, ref: "§ 12 S. 2", page: "S. 462" }] },
    procedure: "brpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "60 CP aus LA_BA_FWE, L 1, L 2, S 1, S 2, P 1s, P 2s, P 1p und P 2p",
        ects: 60,
        sources: [
          { ...LAM, ref: "§ 10", page: "S. 462" },
          { ...BRPO, ref: "§ 29", page: "S. 84 f." },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP, mit der Bachelorarbeit",
      decimals: 2,
      cut: null,
      sources: [
        { ...LAM, ref: "§ 11", page: "S. 462" },
        { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
      ],
    },
    additional: {
      maxEcts: 60,
      wording: "aus den Modulen des Studiengangs, nicht in der Gesamtnote",
      sources: [
        { ...LAM, ref: "§ 2 Abs. 3", page: "S. 458" },
        { ...BRPO, ref: "§ 2 Abs. 5", page: "S. 70" },
      ],
    },
  },
  {
    catalogId: "ma-cultures-of-the-global-south-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...CGS, ref: "§ 16 S. 2", page: "S. 480" }] },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: {
      studySemester: 2,
      wording:
        "Der Doppelabschluss mit Niterói (Brasilien) hat im 3. Fachsemester eigene Module; die Bewerbung ist am Ende des Wintersemesters davor",
      sources: [
        { ...CGS, ref: "§ 5 Abs. 1, Tabelle B", page: "S. 476 f." },
        {
          doc: "Modulhandbuch M.A. Cultures of the Global South 2022",
          ref: "Doppelabschluss",
          page: "S. 4",
          kind: "handbook",
        },
      ],
    },
    thesis: {
      admission: {
        wording:
          "Alle Module, die bis zum 2. Fachsemester vorgesehen sind, dazu Englisch und Französisch oder Spanisch, eine der beiden Sprachen auf C1, die andere auf B2",
        ects: null,
        sources: [{ ...CGS, ref: "§ 10", page: "S. 479" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "40 % Abschlussmodul, 60 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...CGS, ref: "§ 11", page: "S. 479" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 12,
      wording: "aus den Modulen des Studiengangs",
      sources: [{ ...CGS, ref: "§ 3 Abs. 5", page: "S. 475" }, MRPO_ADDITIONAL],
    },
  },
  {
    catalogId: "ma-romanische-sprachwissenschaft-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...RSW, ref: "§ 15 S. 2", page: "S. 203" }] },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: {
      studySemester: 1,
      wording: "Die Profillinie Digital Humanities ist freiwillig; ihre Module beginnen im 1. Fachsemester",
      sources: [{ ...RSW, ref: "§ 5 Abs. 1, Tabelle B", page: "S. 199" }],
    },
    thesis: {
      admission: {
        wording:
          "Alle Module, die bis zum 2. Fachsemester vorgesehen sind, und Lateinkenntnisse: das Latinum oder zwei benotete Scheine aus „Latein für Romanisten“",
        ects: null,
        sources: [{ ...RSW, ref: "§ 12", page: "S. 202" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "40 % Abschlussmodul, 60 % Schnitt der übrigen benoteten Module nach CP; mit Digital Humanities 40 % und 20 % MA-DiHu-01, -02 und -03 im Verhältnis 3 : 3 : 4",
      decimals: 2,
      cut: null,
      sources: [{ ...RSW, ref: "§ 13", page: "S. 202 f." }, MRPO_GRADE],
    },
    additional: {
      maxEcts: null,
      wording: "aus den Modulen des Studiengangs",
      sources: [{ ...RSW, ref: "§ 3 Abs. 4", page: "S. 198" }, MRPO_ADDITIONAL],
    },
  },
];
