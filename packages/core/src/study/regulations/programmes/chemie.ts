/**
 * The rules of the Fachbereich Chemie's B.Sc. Chemie over the whole study, next to its catalogs: PO 2025 (BRPO 2021) and PO 2014
 * (its own AT, until 31.03.2029), and of the Lehramt subject Chemie (B.Ed. PO 2025 and PO 2015, M.Ed. PO 2018, each under the
 * general part of its degree). Each with its paragraph and page of the Amtliche Bekanntmachungen (read 12.12.2026); what no
 * source says is null.
 */
import { atBed, atMed } from "../lehramtSources";
import { ONCE_NEXT_SEMESTER, orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";
import { AT_CHEMIE_2014, BRPO, BT_CHEMIE_2014, BT_CHEMIE_2025 } from "./mathnatSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const AT_BED_2020 = ordinance("AT B.Ed. (Änderung 2020)", 2020);
const BT_BED_CHEMIE_2015 = ordinance("BT B.Ed. Chemie 2015", 2015);
const BT_BED_CHEMIE_2020 = ordinance("BT B.Ed. Chemie (Änderung 2020)", 2020);
const BT_BED_CHEMIE_2025 = ordinance("BT B.Ed. Chemie 2025", 2025);
const BT_MED_CHEMIE = ordinance("BT M.Ed. Chemie 2018", 2018);
const MHB_BED_CHEMIE = {
  doc: "Modulhandbuch B.Ed. Chemie",
  kind: "handbook" as const,
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/chemie/lehre/waehrend-des-studiums/studiengaenge/lehramt/",
};
const BED_EXAMS = { studySemester: 12, sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")] };
const BALA_ADMISSION =
  "Bei einer Arbeit in Chemie: ACLA1, OCLA1, PCLA1 und PLA (oder ALAP) abgeschlossen, die Praktika von zwei der Module ACLA2, OCLA2, PCLA2 und FDCB2, darunter das des Fachgebiets der Arbeit";
const BALA_ADMISSION_2015 =
  "Bei einer Arbeit in Chemie, nach dem Modulhandbuch 2025 (für PO 2015 ist keines veröffentlicht): ACLA1, OCLA1, PCLA1 und PLA (oder ALAP) abgeschlossen, die Praktika von zwei der Module ACLA2, OCLA2 und PCLA2, darunter das des Fachgebiets der Arbeit";
const FACHNOTE = "Fachnote: Schnitt aller benoteten Module des Fachs nach ECTS gewichtet, ohne die Abschlussarbeit";
const VORLEISTUNGEN = "nur Module des M.Ed. vorab: CLAM, VPC";

export const CHEMIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-chemie-po2025",
    po: {
      name: "PO 2025",
      from: "SS 2025",
      until: null,
      sources: [{ ...BT_CHEMIE_2025, ref: "§ 15 S. 2", page: "S. 24" }],
    },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 10, sources: [{ ...BT_CHEMIE_2025, ref: "§ 13", page: "S. 24" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "AL1, AL2, AC1, AC2, AC4, OC1–OC4, AN3, TC, PC1–PC3, P und M bestanden, die Laborpraktika von AC3, OC5 und PC4 bestanden, in der Regel 4 CP überfachliche Kompetenzen",
        ects: null,
        sources: [{ ...BT_CHEMIE_2025, ref: "§ 11", page: "S. 23" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_CHEMIE_2025, ref: "§ 14", page: "S. 24" },
        { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
      ],
    },
    additional: {
      maxEcts: 0,
      wording: "Der BT sieht keine zusätzlichen CP vor",
      sources: [{ ...BRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 70" }],
    },
  },
  {
    catalogId: "bsc-chemie-po2014",
    po: {
      name: "PO 2014",
      from: "WS 2014/15",
      until: "2029-03-31",
      sources: [
        { ...BT_CHEMIE_2014, ref: "§ 13 S. 2", page: "S. 75" },
        { ...BT_CHEMIE_2025, ref: "§ 15 S. 3", page: "S. 24" },
      ],
    },
    procedure: "chemie-bsc-at2014",
    orientationRetake: orientationRetake(["CHE-AL"], ONCE_NEXT_SEMESTER, [
      { ...AT_CHEMIE_2014, ref: "§ 9 S. 2", page: "S. 56" },
      { ...AT_CHEMIE_2014, ref: "§ 24 Abs. 1 S. 1", page: "S. 64" },
      { ...BT_CHEMIE_2014, ref: "§ 8 Abs. 1", page: "S. 74" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Orientierungsprüfung, 12 CP überfachliche Kompetenzen, Allgemeine Chemie, Anorganische Chemie 1, Organische Chemie 1, Physikalische Chemie 1, Physik und Mathematik",
        ects: null,
        sources: [
          { ...AT_CHEMIE_2014, ref: "§ 20", page: "S. 61 f." },
          { ...BT_CHEMIE_2014, ref: "§ 10", page: "S. 74" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet, Soft Skills mit 2 CP",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_CHEMIE_2014, ref: "§ 12", page: "S. 75" },
        { ...AT_CHEMIE_2014, ref: "§ 26 mit § 19 Abs. 3 S. 2", page: "S. 65, 61" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "bed-chemie-po2025",
    po: {
      name: "PO 2025",
      from: "WS 2025/26",
      until: null,
      sources: [{ ...BT_BED_CHEMIE_2025, ref: "§ 12 S. 2", page: "S. 12" }],
    },
    procedure: "bed2015-mnf",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: BALA_ADMISSION,
        ects: null,
        sources: [
          { ...BT_BED_CHEMIE_2025, ref: "§ 9", page: "S. 11" },
          { ...MHB_BED_CHEMIE, ref: "BALA" },
          atBed("§ 15 Nr. 3"),
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: FACHNOTE,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED_CHEMIE_2025, ref: "§ 11", page: "S. 12" }, atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 22,
      wording: VORLEISTUNGEN,
      sources: [
        { ...BT_BED_CHEMIE_2025, ref: "§ 3 Abs. 4", page: "S. 10" },
        { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" },
      ],
    },
  },
  {
    catalogId: "bed-chemie-po2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: "2029-10-31",
      sources: [
        { ...BT_BED_CHEMIE_2015, ref: "§ 9 S. 2", page: "S. 503" },
        { ...BT_BED_CHEMIE_2025, ref: "§ 12 S. 3", page: "S. 12" },
      ],
    },
    procedure: "bed2015-mnf",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: BALA_ADMISSION_2015,
        ects: null,
        sources: [
          { ...BT_BED_CHEMIE_2015, ref: "§ 6", page: "S. 503" },
          { ...MHB_BED_CHEMIE, ref: "BALA" },
          atBed("§ 15 Nr. 3"),
        ],
        // The BT 2015 leaves it to a handbook the department never published for PO 2015: read from the 2025 handbook.
        unconfirmed: true,
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: FACHNOTE,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED_CHEMIE_2015, ref: "§ 8", page: "S. 503" }, atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 22,
      wording: VORLEISTUNGEN,
      sources: [
        { ...BT_BED_CHEMIE_2020, ref: "§ 3 Abs. 4 (neu)", page: "S. 324" },
        { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" },
      ],
    },
  },
  {
    catalogId: "med-chemie-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: null,
      sources: [{ ...BT_MED_CHEMIE, ref: "§ 9 S. 2", page: "S. 838" }],
    },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Chemie: FDCM und IMC und das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED_CHEMIE, ref: "§ 6", page: "S. 837" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: FACHNOTE,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED_CHEMIE, ref: "§ 8", page: "S. 837" }, atMed("§ 14 Abs. 2"), atMed("§ 14 Abs. 3 S. 2")],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] },
  },
];
