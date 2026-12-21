/**
 * The rules of the Deutsches Seminar's M.A. Deutsche Literatur (PO 2022, MRPO 2021) over the whole study, with or without the
 * faculty's Profillinie Digital Humanities. Taken from the Besonderer Teil (AmtlBek 2022 Nr. 4), the module handbook and the MRPO
 * (read 12.12.2026), each with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE, PHIL_ORDINANCES } from "./philSources";

const BT_DLT = { doc: "BT M.A. Deutsche Literatur 2022", kind: "ordinance" as const, url: PHIL_ORDINANCES };
const MHB_DLT = { doc: "Modulhandbuch M.A. Deutsche Literatur", kind: "handbook" as const, url: PHIL_ORDINANCES };

export const GERMANISTIK_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-deutsche-literatur-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: null,
      sources: [{ ...BT_DLT, ref: "§ 11 S. 2", page: "S. 149" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      // The handbook says "DLT-MA-01 bis DLT-MA-09"; § 5 makes three of the four Basismodule count and lets the Profillinie take
      // the place of DLT-MA-08 and -09, so the wording names what a student's own track asks for.
      admission: {
        wording:
          "Die Module vor dem Abschlussmodul bestanden, insgesamt 90 LP: drei der Basismodule DLT-MA-01 bis -04, DLT-MA-05, -06 und -07 sowie DLT-MA-08 und -09 (mit Profillinie Digital Humanities an deren Stelle MA-DiHu-01 bis -03)",
        ects: 90,
        sources: [
          { ...MHB_DLT, ref: "DLT-MA-10", page: "S. 21" },
          { ...BT_DLT, ref: "§ 5 S. 2 und 3, Tabellen A und B", page: "S. 146-148" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "50 % Abschlussmodul, je 10 % die drei gewählten Basismodule aus DLT-MA-01 bis -04, DLT-MA-05 und die Note aus DLT-MA-06 und -07 (die bessere, wenn beide benotet sind); die übrigen Module zählen nicht",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_DLT, ref: "§ 9", page: "S. 148 f." }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 27,
      wording: "aus den Modulen des Studiengangs",
      sources: [{ ...BT_DLT, ref: "§ 3 Abs. 3 S. 1", page: "S. 146" }, MRPO_ADDITIONAL],
    },
  },
];
