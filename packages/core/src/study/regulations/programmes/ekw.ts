/**
 * The rules of the Ludwig-Uhland-Institut für Empirische Kulturwissenschaft's Master over the whole study, next to its catalog:
 * M.A. Empirische Kulturwissenschaft under the MRPO 2021. Each rule with its paragraph and the page of the Amtliche
 * Bekanntmachungen (read 12.12.2026); what no source says is null, never another programme's value. Neither the BT nor the MRPO
 * sets a last study semester (MRPO § 33 leaves it to the BT, which has none).
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const MRPO = { doc: "MRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT_EKW = {
  doc: "BT M.A. Empirische Kulturwissenschaft 2024",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2024/`,
};

export const EKW_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-empirische-kulturwissenschaft-po2024",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [{ ...BT_EKW, ref: "§ 14 S. 2", page: "S. 208" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Module im Umfang von mindestens 60 CP",
        ects: 60,
        sources: [{ ...BT_EKW, ref: "§ 11", page: "S. 207 f." }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "60 % Abschlussmodul M 5, 40/3 % Schnitt der Profillinie, 80/3 % Schnitt aller übrigen benoteten Module, jeweils nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_EKW, ref: "§ 12 Abs. 1", page: "S. 208" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 0,
      wording: "Der Besondere Teil sieht keine zusätzlichen CP vor",
      sources: [{ ...MRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 115" }],
    },
  },
];
