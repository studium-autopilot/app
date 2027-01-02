/**
 * The rules of the two M.A. Soziologie and the M.A. Demokratie und Regieren in der Europäischen Union over the whole study: under the
 * MRPO 2021, and for the M.A. Soziologie with the focus on empirical research under its own general part of 2018. Each rule with its
 * paragraph and the page of the Amtliche Bekanntmachungen (read 02.01.2027); what no source says is null.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE } from "./philSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const BT_DIV = ordinance("BT M.A. Soziologie: Diversität und Gesellschaft 2020", 2020);
const BT_DIV_2021 = ordinance("BT M.A. Soziologie: Diversität und Gesellschaft, Änderung 2021", 2021);
const AT_SESF = ordinance("AT M.A. Soziologie (empirische Sozialforschung) 2018", 2018);
const BT_SESF = ordinance("BT M.A. Soziologie (empirische Sozialforschung) 2018", 2018);
const BT_MADRE = ordinance("BT M.A. Demokratie und Regieren in der Europäischen Union 2024", 2024);
const SOCIOLOGY_GRADE =
  "25 % Prüfungsmodul (Masterarbeit und mündliche Prüfung), 75 % Schnitt der übrigen benoteten Module nach CP gewichtet";
const IFP_ABROAD = {
  doc: "Website des Instituts für Politikwissenschaft",
  ref: "Auslandsaufenthalte",
  kind: "website" as const,
  url: "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/politikwissenschaft/studium/studium/auslandsaufenthalte/",
};

export const SOCIAL_SCIENCES_MASTER_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-soziologie-diversitaet-und-gesellschaft-po2020",
    po: {
      name: "PO 2020",
      from: "WS 2020/21",
      until: null,
      sources: [
        { ...BT_DIV, ref: "§ 17 S. 2", page: "S. 245" },
        { ...BT_DIV_2021, ref: "Art. 2 S. 2", page: "S. 172" },
      ],
    },
    procedure: "mrpo2021-soz-div",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "39 CP aus den Modulen SD-M1, SD-M2, SD-M4.1 und SD-M4.2",
        ects: 39,
        sources: [
          { ...BT_DIV_2021, ref: "Art. 1 Abs. 3 (§ 12)", page: "S. 172" },
          { ...BT_DIV, ref: "§ 12", page: "S. 245" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: `${SOCIOLOGY_GRADE}, ohne SD-M6`,
      decimals: 2,
      cut: null,
      sources: [{ ...BT_DIV, ref: "§ 16", page: "S. 245" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 0,
      wording: "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor",
      sources: [MRPO_ADDITIONAL],
    },
  },
  {
    catalogId: "ma-soziologie-empirische-sozialforschung-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: null,
      sources: [{ ...BT_SESF, ref: "§ 11 S. 2", page: "S. 348" }],
    },
    procedure: "soz-ma2018",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "39 CP aus den Modulen So-M1, So-M2 und dem gewählten Forschungsschwerpunkt (So-M4.1, So-M4.2 oder So-M4.3)",
        ects: 39,
        sources: [{ ...BT_SESF, ref: "§ 8", page: "S. 347" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: `${SOCIOLOGY_GRADE}, ohne So-M6`,
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_SESF, ref: "§ 10", page: "S. 347" },
        { ...AT_SESF, ref: "§ 21 Abs. 2 S. 2 mit § 14 Abs. 3 S. 2", page: "S. 339, 334" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "ma-demokratie-und-regieren-in-der-eu-po2024",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [{ ...BT_MADRE, ref: "§ 14 S. 2", page: "S. 108" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: {
      studySemester: 8,
      wording:
        "die Frist gilt für das Abschlussmodul (MADRE-M18); später, wer die Fristüberschreitung nicht zu vertreten hat",
      sources: [{ ...BT_MADRE, ref: "§ 11", page: "S. 107" }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "75 CP, darunter die Module MADRE-M1 bis MADRE-M4",
        ects: 75,
        sources: [{ ...BT_MADRE, ref: "§ 10", page: "S. 107" }],
      },
      allocation: null,
    },
    // The institute sets one date a year for both semesters of the next academic year, in the middle of February.
    abroadApplication: {
      studySemester: 1,
      months: [2],
      wording:
        "Erasmus+ beim Institut: Bewerbung jedes Jahr bis Mitte Februar fürs folgende Winter- und Sommersemester (10.02.2027 fürs Studienjahr 2027/28)",
      sources: [IFP_ABROAD],
    },
    grade: {
      wording:
        "30 % Abschlussmodul (Masterarbeit und mündliche Prüfung), 70 % Schnitt der übrigen benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_MADRE, ref: "§ 13", page: "S. 108" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 30,
      wording: "nur Module des Studiengangs",
      sources: [{ ...BT_MADRE, ref: "§ 3 Abs. 3", page: "S. 104" }, MRPO_ADDITIONAL],
    },
  },
];
