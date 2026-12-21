/**
 * The rules of the Englisches Seminar's M.A. English Literatures and Cultures (PO 2021, MRPO 2021) over the whole study, with or
 * without the faculty's Profillinie Digital Humanities. Taken from the Besonderer Teil (AmtlBek 2021 Nr. 8, amended 2025 only in
 * its admission rules) and the MRPO (read 12.12.2026), each with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE, PHIL_ORDINANCES } from "./philSources";

const BT_ELC = {
  doc: "BT M.A. English Literatures and Cultures 2021",
  kind: "ordinance" as const,
  url: PHIL_ORDINANCES,
};

export const ANGLISTIK_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-english-literatures-and-cultures-po2021",
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: null,
      sources: [{ ...BT_ELC, ref: "§ 17 S. 2", page: "S. 274" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "ELC-MA 01 bis ELC-MA 05 erfolgreich erbracht",
        ects: null,
        sources: [{ ...BT_ELC, ref: "§ 11", page: "S. 273" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Ohne Profillinie: 50 % Abschlussmodul, 50 % Schnitt von ELC-MA 02 bis 05 nach CP; mit Profillinie Digital Humanities: 50 % Abschlussmodul, 40 % ELC-MA 02 bis 05, 10 % MA-DiHu-01 bis -03 (zueinander 3/10, 3/10, 4/10). ELC-MA 01 zählt nie",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_ELC, ref: "§ 15 Abs. 1 und 2", page: "S. 273" }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 0,
      wording: "Der Besondere Teil sieht keine zusätzlichen CP vor",
      sources: [MRPO_ADDITIONAL],
    },
  },
];
