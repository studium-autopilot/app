/**
 * The rules of M.A. Germanistische Linguistik and M.A. Internationale Literaturen (both PO 2022, AmtlBek 2022 Nr. 4, MRPO 2021)
 * over the whole study. Neither Besonderer Teil names a condition for the thesis; the module handbooks do. Each rule with its
 * paragraph and page (read 02.01.2027).
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE, PHIL_ORDINANCES } from "./philSources";

const ordinance = (doc: string) => ({ doc, kind: "ordinance" as const, url: PHIL_ORDINANCES });
const handbook = (doc: string) => ({ doc, kind: "handbook" as const, url: PHIL_ORDINANCES });
const BT_GLI = ordinance("BT M.A. Germanistische Linguistik 2022");
const MHB_GLI = handbook("Modulhandbuch M.A. Germanistische Linguistik");
const BT_ILT = ordinance("BT M.A. Internationale Literaturen 2022");
const MHB_ILT = handbook("Modulhandbuch M.A. Internationale Literaturen");

export const NEUPHILOLOGIE_MASTER_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-germanistische-linguistik-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: null,
      sources: [{ ...BT_GLI, ref: "§ 11 S. 2", page: "S. 143" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Die Module vor dem Abschlussmodul bestanden, insgesamt 90 LP; die Arbeit wird auf Deutsch geschrieben",
        ects: 90,
        sources: [
          { ...MHB_GLI, ref: "GLI-MA-09", page: "S. 23" },
          { ...BT_GLI, ref: "§ 8 Abs. 3", page: "S. 142" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "60 % Abschlussmodul (Masterarbeit 2/3, mündliche Prüfung 1/3), je 10 % GLI-MA-01, -05 und -07 und 10 % GLI-MA-04, mit Profillinie Digital Humanities statt GLI-MA-04 MA-DiHu-01 bis -03 (zueinander 3/10, 3/10, 4/10); die übrigen Module zählen nicht",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_GLI, ref: "§ 9", page: "S. 143" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 27,
      wording: "aus den Modulen des Studiengangs",
      sources: [{ ...BT_GLI, ref: "§ 3 Abs. 3", page: "S. 140" }, MRPO_ADDITIONAL],
    },
  },
  {
    catalogId: "ma-internationale-literaturen-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: null,
      sources: [{ ...BT_ILT, ref: "§ 10 S. 2", page: "S. 132" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "IL_MA_01 bis IL_MA_05 bestanden",
        ects: null,
        sources: [{ ...MHB_ILT, ref: "IL_MA_09", page: "S. 15" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "25 % Abschlussmodul (Masterarbeit 80 %, mündliche Prüfung 20 %), 75 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_ILT, ref: "§ 9", page: "S. 132" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: null,
      wording: "aus den Modulen des Studiengangs",
      sources: [{ ...BT_ILT, ref: "§ 3 Abs. 3", page: "S. 130" }, MRPO_ADDITIONAL],
    },
  },
];
