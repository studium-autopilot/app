/**
 * The rules of Nano-Science over the whole study, next to its catalogs: B.Sc. under PO 2025 (BRPO 2021) and PO 2018 (the AT of
 * 2013, until 30.09.2030), M.Sc. under PO 2025 (MRPO 2021) and PO 2014 (its own AT, until 30.09.2028). Each with its paragraph
 * and page of the Amtliche Bekanntmachungen (read 02.01.2027); what no source says is null.
 */
import type { StudyRules } from "../types";
import {
  AT_NANO_BSC_2013,
  AT_NANO_MSC_2014,
  BRPO,
  BT_NANO_BSC_2018,
  BT_NANO_BSC_2025,
  BT_NANO_MSC_2014,
  BT_NANO_MSC_2025,
  MRPO,
} from "./mathnatSources";

const ERASMUS = {
  doc: "Erasmus am Fachbereich Biologie",
  kind: "website" as const,
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/biologie/studium/international/studieren-im-ausland/erasmus/",
};
/** For Independent Studies abroad in FS 3, a winter semester: one round a year, until 31 January before it. */
const ABROAD = {
  studySemester: 1,
  months: [1],
  day: 31,
  wording:
    "Erasmus über die Biologie, auch für Nano-Science: Bewerbung im ILIAS-Portal von Mitte Dezember bis 31. Januar",
  sources: [{ ...ERASMUS, ref: "Ablauf der Bewerbung" }],
};
const MODULES_TO_30 = "aus den Modulen des Studiengangs";

export const NANO_SCIENCE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-nano-science-po2025",
    po: {
      name: "PO 2025",
      from: "WS 2025/26",
      until: null,
      sources: [{ ...BT_NANO_BSC_2025, ref: "§ 12 S. 2", page: "S. 95" }],
    },
    procedure: "brpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Alle Pflichtmodule der ersten vier Semester außer Chemie III, in der Ordnung: NANOBI, NANOMBI, NANOMBII, NANOPI, NANOPII, NANOPIII, NANOQM, NANOPP, NANOCI, NANOCII, NANOCP, NANOI, NANOII, NANOMI und NANOMII",
        ects: null,
        sources: [{ ...BT_NANO_BSC_2025, ref: "§ 10", page: "S. 95" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach CP, ohne das Optionsmodul",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NANO_BSC_2025, ref: "§ 11", page: "S. 95" },
        { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
      ],
    },
    additional: {
      maxEcts: 30,
      wording: MODULES_TO_30,
      sources: [{ ...BT_NANO_BSC_2025, ref: "§ 2 Abs. 3", page: "S. 92" }],
    },
  },
  {
    catalogId: "bsc-nano-science-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2030-09-30",
      sources: [
        { ...BT_NANO_BSC_2018, ref: "§ 13 S. 2", page: "S. 574" },
        { ...BT_NANO_BSC_2025, ref: "§ 12 S. 3", page: "S. 95" },
      ],
    },
    procedure: "nano-science-bsc-at2013",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Module im Umfang von 135 CP",
        ects: 135,
        sources: [{ ...BT_NANO_BSC_2018, ref: "§ 10 S. 1", page: "S. 574" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach CP, ohne das Optionsmodul",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_NANO_BSC_2018, ref: "§ 12", page: "S. 574" },
        { ...AT_NANO_BSC_2013, ref: "§ 29 Abs. 2 mit § 22 Abs. 3 S. 2", page: "S. 932, 928" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "msc-nano-science-po2025",
    po: {
      name: "PO 2025",
      from: "WS 2025/26",
      until: null,
      sources: [{ ...BT_NANO_MSC_2025, ref: "§ 14 S. 2", page: "S. 100" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Alle Module bis zum zweiten Fachsemester (M1, M2, M3, M7 und die Focus Modules) und Independent Studies (M8)",
        ects: null,
        sources: [{ ...BT_NANO_MSC_2025, ref: "§ 12", page: "S. 100" }],
      },
      allocation: null,
    },
    abroadApplication: ABROAD,
    grade: {
      wording: "40 % Master Thesis, 60 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NANO_MSC_2025, ref: "§ 13", page: "S. 100" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 30,
      wording: MODULES_TO_30,
      sources: [{ ...BT_NANO_MSC_2025, ref: "§ 3 Abs. 3", page: "S. 98" }],
    },
  },
  {
    catalogId: "msc-nano-science-po2014",
    po: {
      name: "PO 2014",
      from: "WS 2014/15",
      until: "2028-09-30",
      sources: [
        { ...BT_NANO_MSC_2014, ref: "§ 11 S. 2" },
        { ...BT_NANO_MSC_2025, ref: "§ 14 S. 3", page: "S. 100" },
      ],
    },
    procedure: "nano-science-msc-at2014",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Regelmäßige und erfolgreiche Teilnahme an den Modulen M1 bis M8",
        ects: null,
        sources: [{ ...BT_NANO_MSC_2014, ref: "§ 8" }],
      },
      allocation: null,
    },
    abroadApplication: ABROAD,
    grade: {
      wording: "40 % Master Thesis, 60 % Schnitt der übrigen benoteten Module nach CP, ohne Independent Studies",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_NANO_MSC_2014, ref: "§ 10" },
        { ...AT_NANO_MSC_2014, ref: "§ 21 Abs. 2 mit § 14 Abs. 3 S. 2", page: "S. 125, 121" },
      ],
    },
    additional: null,
  },
];
