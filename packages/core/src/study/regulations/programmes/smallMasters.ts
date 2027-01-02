/**
 * The rules of four small Masters with a deadline for the whole degree, all under the MRPO 2021: the Medizinische Fakultät's
 * Infection Biology and Control (AmtlBek 2023 Nr. 14), Medizinische Strahlenwissenschaften (2022 Nr. 7) and Population-Based Medicine
 * (2022 Nr. 29), and the joint Master Comparative & Middle East Politics and Society with the American University in Cairo (2024
 * Nr. 4). Each rule with its paragraph and page (read 02.01.2027); what no source says is null.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE } from "./philSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const CMEPS = ordinance("BT Joint M.A. Comparative & Middle East Politics and Society 2024", 2024);
const IBC = ordinance("BT M.Sc. Infection Biology and Control 2023", 2023);
const MRS = ordinance("BT M.Sc. Medizinische Strahlenwissenschaften 2022", 2022);
const PBM = ordinance("BT M.Sc. Population-Based Medicine 2022", 2022);
/** Each of the four adds "es sei denn, die Fristüberschreitung ist … nicht zu vertreten". */
const NO_FAULT = "später, wer die Fristüberschreitung nicht zu vertreten hat";
const BY_CP = "Schnitt aller benoteten Module nach CP gewichtet";
const NO_ADDITIONAL = {
  maxEcts: 0,
  wording: "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor",
  sources: [MRPO_ADDITIONAL],
};

export const SMALL_MASTER_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-cmeps-po2024",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [{ ...CMEPS, ref: "§ 18 S. 2", page: "S. 122" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 7, wording: NO_FAULT, sources: [{ ...CMEPS, ref: "§ 13", page: "S. 121" }] },
    trackChoice: {
      studySemester: 1,
      wording:
        "Das Profil folgt aus dem ersten Abschluss: Arabisch nach Sozial- oder Politikwissenschaft, Politikwissenschaft nach Nahoststudien",
      sources: [{ ...CMEPS, ref: "§ 5 Abs. 1 S. 2", page: "S. 119" }],
    },
    thesis: {
      admission: {
        wording: "60 CP, darunter 7 und 8 (Profil Arabisch) oder 5a mit 6b bzw. 5b mit 6a (Profil Politikwissenschaft)",
        ects: 60,
        sources: [{ ...CMEPS, ref: "§ 12", page: "S. 121" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: BY_CP,
      decimals: 2,
      cut: null,
      sources: [{ ...CMEPS, ref: "§ 14", page: "S. 121" }, MRPO_GRADE],
    },
    additional: { maxEcts: 30, sources: [{ ...CMEPS, ref: "§ 3 Abs. 3", page: "S. 116" }, MRPO_ADDITIONAL] },
  },
  {
    catalogId: "msc-infection-biology-and-control-po2023",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...IBC, ref: "§ 13 S. 2", page: "S. 225" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 8, wording: NO_FAULT, sources: [{ ...IBC, ref: "§ 11", page: "S. 225" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 60 CP", ects: 60, sources: [{ ...IBC, ref: "§ 10", page: "S. 225" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: BY_CP,
      decimals: 2,
      cut: null,
      sources: [{ ...IBC, ref: "§ 12", page: "S. 225" }, MRPO_GRADE],
    },
    additional: NO_ADDITIONAL,
  },
  {
    catalogId: "msc-medizinische-strahlenwissenschaften-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: null,
      sources: [{ ...MRS, ref: "§ 14 S. 2", page: "S. 278" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 8, wording: NO_FAULT, sources: [{ ...MRS, ref: "§ 11", page: "S. 277" }] },
    trackChoice: {
      studySemester: 1,
      wording: "Das Profil steht mit der Bewerbung fest",
      sources: [{ ...MRS, ref: "§ 5 Abs. 1 S. 2", page: "S. 274" }],
    },
    thesis: {
      admission: { wording: "Mindestens 75 CP", ects: 75, sources: [{ ...MRS, ref: "§ 10", page: "S. 277" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: BY_CP,
      decimals: 2,
      cut: null,
      sources: [{ ...MRS, ref: "§ 12", page: "S. 277" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: null,
      wording: "aus den Modulen des Studiengangs",
      sources: [{ ...MRS, ref: "§ 3 Abs. 3", page: "S. 273" }],
    },
  },
  {
    catalogId: "msc-population-based-medicine-po2023",
    po: {
      name: "PO 2023",
      from: "SS 2023",
      until: null,
      sources: [{ ...PBM, ref: "§ 14 S. 2", page: "S. 788" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 8, wording: NO_FAULT, sources: [{ ...PBM, ref: "§ 11", page: "S. 788" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "PBM-1, PBM-2, PBM-6 und PBM-7 bestanden",
        ects: null,
        sources: [{ ...PBM, ref: "§ 10", page: "S. 787" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: BY_CP,
      decimals: 2,
      cut: null,
      sources: [{ ...PBM, ref: "§ 13", page: "S. 788" }, MRPO_GRADE],
    },
    additional: NO_ADDITIONAL,
  },
];
