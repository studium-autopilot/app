/**
 * The rules of the M.A. Kunstgeschichte in its versions of 2020 and 2025 and of the M.A. Ethnologie/Social and Cultural Anthropology
 * over the whole study (AmtlBek 2020 Nr. 2 and 5, 2025 Nr. 6; read 02.01.2027). Kunstgeschichte's version of 2020 follows the
 * Fachbereich's general part of 2013 and ends on 31.03.2029, its successor the MRPO 2021; Ethnologie follows the general part of the
 * Asien- und Orientwissenschaften. What no source says is null; no source names a day for choosing a Profillinie.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE } from "./philSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const KUG_2020 = ordinance("BT M.A. Kunstgeschichte 2020", 2020);
const KUG_2025 = ordinance("BT M.A. Kunstgeschichte 2025", 2025);
const AT_AKU = ordinance("AT M.A. Altertums- und Kunstwissenschaften 2013", 2013);
const ETH = ordinance("BT M.A. Ethnologie/Social and Cultural Anthropology 2020", 2020);
const AT_AOW = ordinance("AT M.A. Asien- und Orientwissenschaften 2012", 2012);

export const ART_ANTHROPOLOGY_MASTER_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-kunstgeschichte-po2025",
    po: {
      name: "PO 2025",
      from: "WS 2025/26",
      until: null,
      sources: [{ ...KUG_2025, ref: "§ 13 S. 2", page: "S. 123" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "84 CP: alle Module der Fachsemester 1 bis 3 außer dem Kolloquium (KUG-MA-07)",
        ects: 84,
        sources: [{ ...KUG_2025, ref: "§ 10", page: "S. 123" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "40 % Prüfungsmodul KUG-MA-08, 60 % Schnitt der übrigen benoteten Module nach CP; mit Profillinie 40 % Fachmodule und 20 % Profillinie (Digital Humanities: 3/10, 3/10 und 4/10)",
      decimals: 2,
      cut: null,
      sources: [{ ...KUG_2025, ref: "§ 11", page: "S. 123" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 0,
      wording: "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor",
      sources: [MRPO_ADDITIONAL],
    },
  },
  {
    catalogId: "ma-kunstgeschichte-po2020",
    po: {
      name: "PO 2020",
      from: "SS 2020",
      until: "2029-03-31",
      sources: [
        { ...KUG_2020, ref: "§ 11 S. 2", page: "S. 35" },
        { ...KUG_2025, ref: "§ 13 S. 3", page: "S. 123" },
      ],
    },
    procedure: "aku-ma2013",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "84 CP: KUG-MA-01 bis 06, mit Profillinie deren Module statt 05 und 06",
        ects: 84,
        sources: [{ ...KUG_2020, ref: "§ 8", page: "S. 34" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "40 % Prüfungsmodul KUG-MA-08, 60 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: true,
      sources: [
        { ...KUG_2020, ref: "§ 10", page: "S. 34" },
        { ...AT_AKU, ref: "§ 21 Abs. 2, § 14 Abs. 3 S. 2", page: "S. 155, 151" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "ma-ethnologie-po2020",
    po: {
      name: "PO 2020",
      from: "WS 2020/21",
      until: null,
      sources: [{ ...ETH, ref: "§ 12 S. 2", page: "S. 125" }],
    },
    procedure: "aow-ma2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "87 CP und die Lehrveranstaltungen der Fachsemester 1 bis 3",
        ects: 87,
        sources: [{ ...ETH, ref: "§ 8", page: "S. 125" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "30 % Prüfungsmodul ETH-MA-08, 70 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: true,
      sources: [
        { ...ETH, ref: "§ 11", page: "S. 125" },
        { ...AT_AOW, ref: "§ 21 Abs. 2 S. 2, § 14 Abs. 3 S. 2", page: "S. 1337, 1332" },
      ],
    },
    additional: null,
  },
];
