/**
 * The rules of the Hector-Institut für Empirische Bildungsforschung's programmes: the B.Sc. and M.Sc. Empirische
 * Bildungsforschung und Pädagogische Psychologie and the M.A. Schulmanagement und Leadership, a weiterbildender Master beside a
 * job. Each has its PO 2025, in force from WS 2026/27, and the one before, which students who started earlier keep. Only the
 * B.Sc.'s PO 2019 has a general part of its own. Every rule with its paragraph and page (read 02.01.2027); what no source says
 * is null.
 */
import type { StudyRules } from "../types";
import {
  allExamsBy,
  bachelorGrade,
  masterGrade,
  NO_ADDITIONAL_BACHELOR,
  NO_ADDITIONAL_MASTER,
  published,
  thesisAfter,
  thesisFrom,
} from "./educationSources";

const BSC_2025 = published("BT B.Sc. Empirische Bildungsforschung und Pädagogische Psychologie 2025", 2025);
const BSC_2019 = published("BT B.Sc. Empirische Bildungsforschung und Pädagogische Psychologie 2019", 2019);
const BSC_2019_AT = published("AT B.Sc. Empirische Bildungsforschung und Pädagogische Psychologie 2019", 2019);
const MSC_2025 = published("BT M.Sc. Empirische Bildungsforschung und Pädagogische Psychologie 2025", 2025);
const MSC_2022 = published("BT M.Sc. Empirische Bildungsforschung und Pädagogische Psychologie 2022", 2022);
const SML_2025 = published("BT M.A. Schulmanagement und Leadership 2025", 2025);
const SML_2021 = published("BT M.A. Schulmanagement und Leadership 2021", 2021);

const ALL_GRADED = "Schnitt aller benoteten Module nach CP gewichtet";

export const HECTOR_INSTITUT_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-empirische-bildungsforschung-und-paedagogische-psychologie-po2025",
    procedure: "brpo2021-uni",
    po: { name: "PO 2025", from: "WS 2026/27", until: null, sources: [BSC_2025("§ 12 S. 2", "S. 303")] },
    allExamsBy: allExamsBy(10, BSC_2025("§ 10", "S. 302")),
    trackChoice: null,
    thesis: thesisAfter("Module 1, 5, 6 und 10 bestanden", null, BSC_2025("§ 9", "S. 302")),
    abroadApplication: null,
    grade: bachelorGrade(
      "20 % Abschlussmodul, 80 % Schnitt aller übrigen benoteten Module nach CP",
      BSC_2025("§ 11", "S. 302"),
    ),
    additional: NO_ADDITIONAL_BACHELOR,
  },
  {
    catalogId: "bsc-empirische-bildungsforschung-und-paedagogische-psychologie-po2019",
    procedure: "ebpp-bsc2019",
    po: {
      name: "PO 2019",
      from: "WS 2019/20",
      until: "2030-09-30",
      sources: [BSC_2019("§ 12 S. 2", "S. 278"), BSC_2025("§ 12 S. 3", "S. 303")],
    },
    allExamsBy: allExamsBy(10, BSC_2019("§ 10", "S. 278")),
    trackChoice: null,
    thesis: thesisAfter("Module 1, 4 und 5 bestanden", null, BSC_2019("§ 8", "S. 278")),
    abroadApplication: null,
    // Neither ordinance nor handbook says whether the three Wahlpflichtmodule (36 CP) are graded; the handbook leaves the field blank.
    grade: {
      wording:
        "20 % Abschlussmodul, 80 % Schnitt aller übrigen benoteten Module nach CP. Ob Modul 9, 10 und 11 benotet sind, lassen Ordnung und Modulhandbuch offen: Eine eingetragene Note zählt mit",
      decimals: 2,
      cut: true,
      unconfirmed: true,
      sources: [BSC_2019("§ 11", "S. 278"), BSC_2019_AT("§ 35 Abs. 2 mit § 19 Abs. 3 S. 2", "S. 264, 271")],
    },
    additional: { maxEcts: 0, sources: [BSC_2019_AT("§ 2 Abs. 6 S. 5", "S. 256")] },
  },
  {
    catalogId: "msc-empirische-bildungsforschung-und-paedagogische-psychologie-po2025",
    procedure: "mrpo2021-uni",
    po: { name: "PO 2025", from: "WS 2026/27", until: null, sources: [MSC_2025("§ 12 S. 2", "S. 308")] },
    allExamsBy: null,
    trackChoice: null,
    thesis: thesisAfter("Module 01, 03 und 04 bestanden", null, MSC_2025("§ 10", "S. 308")),
    abroadApplication: null,
    grade: masterGrade(ALL_GRADED, MSC_2025("§ 11", "S. 308")),
    additional: NO_ADDITIONAL_MASTER,
  },
  {
    catalogId: "msc-empirische-bildungsforschung-und-paedagogische-psychologie-po2022",
    procedure: "mrpo2021-uni",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: "2028-09-30",
      sources: [MSC_2022("§ 12 S. 2", "S. 378"), MSC_2025("§ 12 S. 3", "S. 308")],
    },
    allExamsBy: null,
    trackChoice: null,
    thesis: thesisAfter("Module 01, 03 und 04 bestanden", null, MSC_2022("§ 10", "S. 377")),
    abroadApplication: null,
    grade: masterGrade(ALL_GRADED, MSC_2022("§ 11", "S. 377")),
    additional: NO_ADDITIONAL_MASTER,
  },
  {
    catalogId: "ma-schulmanagement-und-leadership-po2025",
    procedure: "mrpo2021-uni",
    po: { name: "PO 2025", from: "WS 2026/27", until: null, sources: [SML_2025("§ 14 S. 2", "S. 314")] },
    allExamsBy: null,
    trackChoice: null,
    thesis: thesisFrom(30, SML_2025("§ 11", "S. 314")),
    abroadApplication: null,
    grade: masterGrade(ALL_GRADED, SML_2025("§ 13", "S. 314")),
    additional: NO_ADDITIONAL_MASTER,
  },
  {
    catalogId: "ma-schulmanagement-und-leadership-po2021",
    procedure: "mrpo2021-uni",
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: "2028-09-30",
      sources: [SML_2021("§ 16 S. 2", "S. 524"), SML_2025("§ 14 S. 3", "S. 314")],
    },
    // "Eine Frist für den Studienabschluss ist derzeit nicht vorgesehen" (§ 13).
    allExamsBy: null,
    trackChoice: null,
    thesis: thesisFrom(30, SML_2021("§ 11", "S. 524")),
    abroadApplication: null,
    grade: masterGrade(ALL_GRADED, SML_2021("§ 15", "S. 524")),
    additional: NO_ADDITIONAL_MASTER,
  },
];
