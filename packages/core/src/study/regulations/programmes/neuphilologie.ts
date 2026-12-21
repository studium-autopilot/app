/**
 * The rules of the Fachbereich Neuphilologie's own M.A. Literatur- und Kulturtheorie (PO 2022, MRPO 2021) over the whole study.
 * Taken from the Besonderer Teil (AmtlBek 2022 Nr. 5), the module handbook and the MRPO (read 12.12.2026), each with its paragraph
 * and page.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE, PHIL_ORDINANCES } from "./philSources";

const BT_LKT = { doc: "BT M.A. Literatur- und Kulturtheorie 2022", kind: "ordinance" as const, url: PHIL_ORDINANCES };
const MHB_LKT = {
  doc: "Modulhandbuch M.A. Literatur- und Kulturtheorie",
  kind: "handbook" as const,
  url: PHIL_ORDINANCES,
};

export const NEUPHILOLOGIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-literatur-und-kulturtheorie-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: null,
      sources: [{ ...BT_LKT, ref: "§ 11 S. 2", page: "S. 164" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Alle Module LKT-MA-01 bis LKT-MA-08",
        ects: null,
        sources: [{ ...MHB_LKT, ref: "LKT-MA-09", page: "S. 18" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "50 % Abschlussmodul, je 10 % LKT-MA-01, -02, -03, -04 und -05",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_LKT, ref: "§ 9", page: "S. 164" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 27,
      wording: "aus den Modulen des Studiengangs",
      sources: [{ ...BT_LKT, ref: "§ 3 Abs. 3 S. 1", page: "S. 162" }, MRPO_ADDITIONAL],
    },
  },
];
