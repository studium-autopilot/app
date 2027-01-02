/**
 * The rules of Molekulare Medizin over the whole study, next to its catalogs: B.Sc. PO 2023 (BRPO 2021) and PO 2017 (its own AT,
 * until 30.09.2030), M.Sc. Molecular Medicine PO 2017 (its own AT). Each with its paragraph and page of the Amtliche
 * Bekanntmachungen (read 02.01.2027); what no source says is null.
 */
import type { StudyRules } from "../types";
import { BRPO } from "./mathnatSources";
import {
  AT_MOLMED_BSC_2017,
  AT_MOLMED_MSC_2017,
  BT_MOLMED_BSC_2017,
  BT_MOLMED_BSC_2023,
  BT_MOLMED_MSC_2017,
} from "./medSources";

export const MOLEKULARE_MEDIZIN_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-molekulare-medizin-po2023",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...BT_MOLMED_BSC_2023, ref: "§ 13 S. 2", page: "S. 47" }],
    },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 12, sources: [{ ...BT_MOLMED_BSC_2023, ref: "§ 10", page: "S. 47" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 120 CP aus den Modulen des Studiengangs",
        ects: 120,
        sources: [{ ...BT_MOLMED_BSC_2023, ref: "§ 9", page: "S. 47" }],
      },
      allocation: null,
    },
    // The third year is abroad by the ordinance (§ 4 Abs. 3); the Erasmus places for it are given out a year ahead,
    // while an internship needs no application here, so the app's "freiwillig" fits the application and not the year.
    abroadApplication: {
      studySemester: 3,
      months: [11],
      day: 30,
      wording:
        "Erasmus-Plätze für das Auslandsjahr bei der Auslandskoordination der Medizinischen Fakultät; ein Praktikum selbst organisieren",
      sources: [
        {
          doc: "Website der Medizinischen Fakultät",
          ref: "Molekulare Medizin, Erasmus Bewerbung",
          kind: "website",
          url: "https://www.medizin.uni-tuebingen.de/de/medizinische-fakultaet/studium-und-lehre/studiengaenge/molekulare-medizin",
        },
      ],
    },
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet, ohne das Auslandsjahr (Module 23.1 und 23.2)",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_MOLMED_BSC_2023, ref: "§ 12", page: "S. 47" },
        { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
      ],
    },
    additional: {
      maxEcts: 60,
      wording: "nur Module des Studiengangs",
      sources: [
        { ...BT_MOLMED_BSC_2023, ref: "§ 2 Abs. 3", page: "S. 42" },
        { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" },
      ],
    },
  },
  {
    catalogId: "bsc-molekulare-medizin-po2017",
    po: {
      name: "PO 2017",
      from: "WS 2017/18",
      until: "2030-09-30",
      sources: [
        { ...AT_MOLMED_BSC_2017, ref: "§ 31 S. 2", page: "S. 239" },
        { ...BT_MOLMED_BSC_2023, ref: "§ 13 S. 3", page: "S. 48" },
      ],
    },
    procedure: "molekulare-medizin-bsc-at2017",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Orientierungsprüfung und mindestens 120 ECTS",
        ects: 120,
        sources: [
          { ...BT_MOLMED_BSC_2017, ref: "§ 10", page: "S. 245" },
          { ...AT_MOLMED_BSC_2017, ref: "§ 17 Nr. 2", page: "S. 231" },
        ],
      },
      allocation: null,
    },
    // Everybody on this PO is past the year abroad (semester 9 or later).
    abroadApplication: null,
    grade: {
      wording: "Schnitt der Bachelorarbeit und aller anderen benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_MOLMED_BSC_2017, ref: "§ 12", page: "S. 246" },
        { ...AT_MOLMED_BSC_2017, ref: "§ 23 Abs. 2 mit § 16 Abs. 3 S. 2", page: "S. 235, 230" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "msc-molekulare-medizin-po2017",
    po: {
      name: "PO 2017",
      from: "WS 2017/18",
      until: null,
      sources: [{ ...BT_MOLMED_MSC_2017, ref: "§ 11 S. 2", page: "S. 268" }],
    },
    procedure: "molekulare-medizin-msc-at2017",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 18 ECTS",
        ects: 18,
        sources: [{ ...BT_MOLMED_MSC_2017, ref: "§ 8", page: "S. 267" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt der Master Thesis und der anderen benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_MOLMED_MSC_2017, ref: "§ 10", page: "S. 267" },
        { ...AT_MOLMED_MSC_2017, ref: "§ 21 Abs. 2 mit § 14 Abs. 3 S. 2", page: "S. 260, 255" },
      ],
    },
    additional: null,
  },
];
