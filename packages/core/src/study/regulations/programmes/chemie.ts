/**
 * The rules of the Fachbereich Chemie's B.Sc. Chemie over the whole study, next to its catalogs: PO 2025 (BRPO 2021) and PO 2014
 * (its own AT, until 31.03.2029). Each with its paragraph and page of the Amtliche Bekanntmachungen (read 12.12.2026); what no
 * source says is null.
 */
import type { StudyRules } from "../types";
import { AT_CHEMIE_2014, BRPO, BT_CHEMIE_2014, BT_CHEMIE_2025 } from "./mathnatSources";

export const CHEMIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-chemie-po2025",
    po: { name: "PO 2025", from: "SS 2025", until: null, sources: [{ ...BT_CHEMIE_2025, ref: "§ 15 S. 2", page: "S. 24" }] },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 10, sources: [{ ...BT_CHEMIE_2025, ref: "§ 13", page: "S. 24" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "AL1, AL2, AC1, AC2, AC4, OC1–OC4, AN3, TC, PC1–PC3, P und M bestanden, die Laborpraktika von AC3, OC5 und PC4 bestanden, in der Regel 4 CP überfachliche Kompetenzen",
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
      sources: [{ ...BT_CHEMIE_2025, ref: "§ 14", page: "S. 24" }, { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" }],
    },
    additional: { maxEcts: 0, wording: "Der BT sieht keine zusätzlichen CP vor", sources: [{ ...BRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 70" }] },
  },
  {
    catalogId: "bsc-chemie-po2014",
    po: { name: "PO 2014", from: "WS 2014/15", until: "2029-03-31", sources: [{ ...BT_CHEMIE_2014, ref: "§ 13 S. 2", page: "S. 75" }, { ...BT_CHEMIE_2025, ref: "§ 15 S. 3", page: "S. 24" }] },
    procedure: "chemie-bsc-at2014",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Orientierungsprüfung, 12 CP überfachliche Kompetenzen, Allgemeine Chemie, Anorganische Chemie 1, Organische Chemie 1, Physikalische Chemie 1, Physik und Mathematik",
        ects: null,
        sources: [{ ...AT_CHEMIE_2014, ref: "§ 20", page: "S. 61 f." }, { ...BT_CHEMIE_2014, ref: "§ 10", page: "S. 74" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet, Soft Skills mit 2 CP",
      decimals: 2,
      cut: true,
      sources: [{ ...BT_CHEMIE_2014, ref: "§ 12", page: "S. 75" }, { ...AT_CHEMIE_2014, ref: "§ 26 mit § 19 Abs. 3 S. 2", page: "S. 65, 61" }],
    },
    additional: null,
  },
];
