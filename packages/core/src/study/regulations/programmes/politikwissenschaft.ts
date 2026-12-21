/**
 * The rules of the Institut für Politikwissenschaft's Masters over the whole study, next to their catalogs: M.A. Peace Research and
 * International Relations and the Master of Public Policy and Social Change, both under the MRPO 2021. Each rule with its paragraph
 * and the page of the Amtliche Bekanntmachungen (read 12.12.2026); what no source says is null, never another programme's value.
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const MRPO = { doc: "MRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT_PIR = {
  doc: "BT M.A. Peace Research and International Relations 2024",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2024/`,
};
const BT_MPPSC = {
  doc: "BT Master of Public Policy and Social Change 2022",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2022/`,
};

export const POLITIKWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-peace-research-and-international-relations-po2024",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [{ ...BT_PIR, ref: "§ 13 S. 2", page: "S. 113" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: {
      studySemester: 8,
      wording: "die Frist gilt nur für das Abschlussmodul M16 (Masterarbeit und mündliche Prüfung)",
      sources: [{ ...BT_PIR, ref: "§ 10", page: "S. 113" }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 70 CP aus den Modulen M1 bis M14",
        ects: 70,
        sources: [{ ...BT_PIR, ref: "§ 9", page: "S. 113" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "40 % Abschlussmodul M16, 60 % Schnitt aller übrigen benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_PIR, ref: "§ 12", page: "S. 113" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_PIR, ref: "§ 3 Abs. 3", page: "S. 110" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "ma-public-policy-and-social-change-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...BT_MPPSC, ref: "§ 13 S. 2", page: "S. 606" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 7, sources: [{ ...BT_MPPSC, ref: "§ 11", page: "S. 606" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Alle CP der Module M1 bis M5 und 12 CP aus M6 und M7",
        ects: null,
        sources: [{ ...BT_MPPSC, ref: "§ 10", page: "S. 606" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "30 % Abschlussmodul M8, 70 % Schnitt aller übrigen benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_MPPSC, ref: "§ 12", page: "S. 606" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 15,
      sources: [
        { ...BT_MPPSC, ref: "§ 3 Abs. 3", page: "S. 604" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
];
