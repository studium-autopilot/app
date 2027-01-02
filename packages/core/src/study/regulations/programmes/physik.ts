/**
 * The rules of the Fachbereich Physik's programmes over the whole study, next to their catalogs: B.Sc. Physik under PO 2022
 * (BRPO 2021) and under PO 2013 (its own AT, until 31.03.2030), M.Sc. Physik under PO 2025 (MRPO 2021), and of the Lehramt
 * subject Physik (B.Ed. PO 2025 and PO 2015, M.Ed. PO 2025 and PO 2018, each under the general part of its degree). Each with its
 * paragraph and page of the Amtliche Bekanntmachungen (read 12.12.2026, the Lehramt 13.12.2026); what no source says is null.
 */
import { atBed, atMed } from "../lehramtSources";
import { ONCE_NEXT_SEMESTER, orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";
import {
  AENDS_PHYSIK_2025,
  AT_PHYSIK_2013,
  BRPO,
  BT_PHYSIK_2013,
  BT_PHYSIK_2022,
  BT_PHYSIK_MSC_2025,
  MRPO,
} from "./mathnatSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const AT_BED_2020 = ordinance("AT B.Ed. (Änderung 2020)", 2020);
const BT_BED_PHYSIK = ordinance("BT B.Ed. Physik 2015", 2015);
const BT_BED_PHYSIK_2020 = ordinance("BT B.Ed. Physik (Änderung 2020)", 2020);
const BT_BED_PHYSIK_2025 = ordinance("BT B.Ed. Physik (Änderung 2025)", 2025);
const BT_MED_PHYSIK = ordinance("BT M.Ed. Physik 2018", 2018);
const BT_MED_PHYSIK_2025 = ordinance("BT M.Ed. Physik (Änderung 2025)", 2025);
const BED_EXAMS = { studySemester: 12, sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")] };
const MED_EXAMS = { studySemester: 8, sources: [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")] };
const MED_ADDITIONAL = { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] };
const BED_THESIS =
  "Bei einer Arbeit in Physik: die CP aller Module, die die Modultabelle bis zum 5. Fachsemester vorsieht";
const FACHNOTE = "Fachnote: Schnitt aller benoteten Module des Fachs nach ECTS gewichtet, ohne die Abschlussarbeit";
const BED_GRADE = {
  wording: FACHNOTE,
  decimals: 1,
  cut: true as const,
  sources: [{ ...BT_BED_PHYSIK, ref: "§ 8", page: "S. 575" }, atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")],
};
const MED_GRADE = {
  wording: FACHNOTE,
  decimals: 1,
  cut: true as const,
  sources: [{ ...BT_MED_PHYSIK, ref: "§ 8", page: "S. 928" }, atMed("§ 14 Abs. 2"), atMed("§ 14 Abs. 3 S. 2")],
};

const LEHRAMT_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-physik-po2025",
    po: {
      name: "PO 2025",
      from: "WS 2025/26",
      until: null,
      sources: [{ ...BT_BED_PHYSIK_2025, ref: "Art. 2 S. 2", page: "S. 187" }],
    },
    procedure: "bed2015-mnf",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: BED_THESIS,
        ects: null,
        sources: [{ ...BT_BED_PHYSIK, ref: "§ 6", page: "S. 575" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: BED_GRADE,
    additional: {
      maxEcts: 6,
      wording: "nur MLP112 des M.Ed. vorab",
      sources: [
        { ...BT_BED_PHYSIK_2025, ref: "BT § 3 Abs. 4", page: "S. 187" },
        { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" },
      ],
    },
  },
  {
    catalogId: "bed-physik-po2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: "2031-09-30",
      sources: [
        { ...BT_BED_PHYSIK, ref: "§ 9", page: "S. 575" },
        { ...BT_BED_PHYSIK_2025, ref: "Art. 2 S. 3", page: "S. 187" },
      ],
    },
    procedure: "bed2015-mnf",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: BED_THESIS,
        ects: null,
        sources: [{ ...BT_BED_PHYSIK, ref: "§ 6", page: "S. 575" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: BED_GRADE,
    additional: {
      maxEcts: 6,
      wording: "nur MLP12 des M.Ed. vorab",
      sources: [
        { ...BT_BED_PHYSIK_2020, ref: "BT § 3 Abs. 4 (neu)", page: "S. 354" },
        { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" },
      ],
    },
  },
  {
    catalogId: "med-physik-po2025",
    po: {
      name: "PO 2025",
      from: "WS 2025/26",
      until: null,
      sources: [{ ...BT_MED_PHYSIK_2025, ref: "Art. 2 S. 2", page: "S. 160" }],
    },
    procedure: "med2018",
    allExamsBy: MED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Physik: die CP von MLP110 und das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED_PHYSIK_2025, ref: "BT § 6", page: "S. 160" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: MED_GRADE,
    additional: MED_ADDITIONAL,
  },
  {
    catalogId: "med-physik-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2029-09-30",
      sources: [
        { ...BT_MED_PHYSIK, ref: "§ 9 S. 2", page: "S. 929" },
        { ...BT_MED_PHYSIK_2025, ref: "Art. 2 S. 3", page: "S. 160" },
      ],
    },
    procedure: "med2018",
    allExamsBy: MED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Physik: die CP von MLP10 und das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED_PHYSIK, ref: "§ 6", page: "S. 928" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: MED_GRADE,
    additional: MED_ADDITIONAL,
  },
];

export const PHYSIK_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-physik-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: null,
      sources: [
        { ...BT_PHYSIK_2022, ref: "§ 15 S. 2", page: "S. 455" },
        { ...AENDS_PHYSIK_2025, ref: "Art. 2", page: "S. 191" },
      ],
    },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 14, sources: [{ ...BT_PHYSIK_2022, ref: "§ 12", page: "S. 454" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "PGK1 und PGK2 bestanden, dazu die Voraussetzungen der BRPO",
        ects: null,
        sources: [{ ...BT_PHYSIK_2022, ref: "§ 10", page: "S. 454" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Schnitt nach CP: die bessere Note aus PGK1 und PGK2 und aus PGKAM und PGKOP, die zwei besten aus MP1–MP3, BMEPAAPK oder BMEPPNK, BMTPQM, 15 CP Ergänzungsmodule, Vertiefungsfach, Abschlussmodul doppelt",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_PHYSIK_2022, ref: "§ 13", page: "S. 455" },
        { ...AENDS_PHYSIK_2025, ref: "Art. 1 Nr. 3", page: "S. 190 f." },
        { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
      ],
    },
    additional: {
      maxEcts: null,
      wording: "zusätzliche CP aus den Modulen des Studiengangs; der BT nennt keine Höchstzahl",
      sources: [
        { ...BT_PHYSIK_2022, ref: "§ 2 Abs. 3", page: "S. 451" },
        { ...BRPO, ref: "§ 2 Abs. 5", page: "S. 70" },
      ],
    },
  },
  {
    catalogId: "bsc-physik-po2013",
    po: {
      name: "PO 2013",
      from: "WS 2013/14",
      until: "2030-03-31",
      sources: [
        { ...BT_PHYSIK_2013, ref: "§ 13 S. 2", page: "S. 793" },
        { ...BT_PHYSIK_2022, ref: "§ 15 S. 3", page: "S. 455" },
      ],
    },
    procedure: "physik-bsc-at2013",
    orientationRetake: orientationRetake(["PGK1", "PGK2", "MP1", "MP2"], ONCE_NEXT_SEMESTER, [
      { ...AT_PHYSIK_2013, ref: "§ 9 S. 2", page: "S. 771" },
      { ...AT_PHYSIK_2013, ref: "§ 27 Abs. 1 S. 1", page: "S. 780" },
      { ...BT_PHYSIK_2013, ref: "§ 8 Abs. 1", page: "S. 791" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Orientierungs- und Zwischenprüfung bestanden, 6 CP überfachliche Kompetenzen",
        ects: null,
        sources: [
          { ...AT_PHYSIK_2013, ref: "§ 23", page: "S. 777" },
          { ...BT_PHYSIK_2013, ref: "§ 10", page: "S. 792" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "80 % Schnitt nach CP aus einer Note der Grundkurse, zwei der Mathematik, drei der Basismodule EP, zwei der Basismodule TP, 18 CP Ergänzungsmodulen und der Bachelorarbeit; 20 % die Prüfung im Vertiefungsfach",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_PHYSIK_2013, ref: "§ 12", page: "S. 792" },
        { ...AT_PHYSIK_2013, ref: "§ 29 Abs. 2 mit § 22 Abs. 3 S. 2", page: "S. 781, 777" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "msc-physik-po2025",
    po: {
      name: "PO 2025",
      from: "WS 2025/26",
      until: null,
      sources: [{ ...BT_PHYSIK_MSC_2025, ref: "§ 22 S. 2", page: "S. 169" }],
    },
    procedure: "mrpo2021-physik-msc",
    allExamsBy: {
      studySemester: 5,
      wording: "bis zu 2 Semester später, wer Brückenkurse für fehlende Bachelor-CP erbringt",
      sources: [
        { ...BT_PHYSIK_MSC_2025, ref: "§ 12 S. 1", page: "S. 166" },
        { ...BT_PHYSIK_MSC_2025, ref: "§ 12 S. 3", page: "S. 166" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "240 CP im Bachelor, sonst die vom Prüfungsausschuss festgelegten zusätzlichen Module (in der Regel das Vertiefungsfach des B.Sc. Physik); Ausgabe des Themas zu Beginn von FSMA und MKPP",
        ects: null,
        sources: [
          { ...BT_PHYSIK_MSC_2025, ref: "§ 10", page: "S. 165" },
          { ...BT_PHYSIK_MSC_2025, ref: "§ 9 Abs. 2", page: "S. 165" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Note der Master-Arbeit; Brückenkurse zählen nicht",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_PHYSIK_MSC_2025, ref: "§ 13", page: "S. 166" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 30,
      wording: "aus den Modulen des Studiengangs",
      sources: [
        { ...BT_PHYSIK_MSC_2025, ref: "§ 3 Abs. 3", page: "S. 163" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  ...LEHRAMT_RULES,
];
