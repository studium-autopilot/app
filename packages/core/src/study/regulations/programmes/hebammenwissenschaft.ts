/**
 * The rules of Hebammenwissenschaft over the whole study, next to its catalogs: B.Sc. PO 2024 and PO 2020, each with an AT of its
 * own that holds the state exam too, and M.Sc. Hebammenwissenschaft und Frauengesundheit PO 2022 (MRPO 2021). Each with its
 * paragraph and page of the Amtliche Bekanntmachungen (read 02.01.2027); what no source says is null.
 */
import type { StudyRules } from "../types";
import { MRPO } from "./mathnatSources";
import { AT_HEB_2024, BT_HEB_2020, BT_HEB_2024, BT_HWFG_2022 } from "./medSources";

export const HEBAMMENWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-hebammenwissenschaft-po2024",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [
        { ...AT_HEB_2024, ref: "§ 51 S. 2", page: "S. 246" },
        { ...BT_HEB_2024, ref: "§ 21", page: "S. 256" },
      ],
    },
    procedure: "hebammenwissenschaft-bsc-at2024",
    allExamsBy: { studySemester: 10, sources: [{ ...BT_HEB_2024, ref: "§ 19", page: "S. 256" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 120 CP",
        ects: 120,
        sources: [{ ...BT_HEB_2024, ref: "§ 13", page: "S. 254" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Schnitt aller benoteten Module nach CP gewichtet; die Bachelorarbeit und die Module der staatlichen Prüfung (6.1 und 7.1) zählen doppelt",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_HEB_2024, ref: "§ 20", page: "S. 256" }],
    },
    additional: null,
  },
  {
    catalogId: "bsc-hebammenwissenschaft-po2020",
    po: {
      name: "PO 2020",
      from: "WS 2020/21",
      until: "2028-09-30",
      onApplicationBy: "2025-03-31",
      sources: [
        { ...BT_HEB_2020, ref: "§ 19 S. 2", page: "S. 35" },
        { ...AT_HEB_2024, ref: "§ 51 S. 3 und 4", page: "S. 246" },
      ],
    },
    procedure: "hebammenwissenschaft-bsc-at2020",
    allExamsBy: { studySemester: 10, sources: [{ ...BT_HEB_2020, ref: "§ 17", page: "S. 35" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 120 CP", ects: 120, sources: [{ ...BT_HEB_2020, ref: "§ 11", page: "S. 33" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Schnitt aller benoteten Module nach CP gewichtet; Bachelorarbeit mit Kolloquium und die Module der staatlichen Prüfung (6.1 und 7.1) zählen doppelt",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_HEB_2020, ref: "§ 18", page: "S. 35" }],
    },
    additional: null,
  },
  {
    catalogId: "msc-hebammenwissenschaft-und-frauengesundheit-po2022",
    po: {
      name: "PO 2022",
      from: "SS 2022",
      until: null,
      sources: [{ ...BT_HWFG_2022, ref: "§ 15 S. 2", page: "S. 84" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 7, sources: [{ ...BT_HWFG_2022, ref: "§ 12", page: "S. 83" }] },
    // The two tracks are the start terms, settled with the first semester.
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_HWFG_2022, ref: "§ 13", page: "S. 84" }],
    },
    additional: {
      maxEcts: 6,
      wording: "nur das freiwillige Modul H2b",
      sources: [
        { ...BT_HWFG_2022, ref: "§ 3 Abs. 3", page: "S. 80" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
];
