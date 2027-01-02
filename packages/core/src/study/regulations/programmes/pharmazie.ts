/**
 * The rules of the M.Sc. Pharmaceutical Sciences and Technologies over the whole study, next to its catalog: PO 2013 with its own
 * AT, as amended in 2019, with paragraph and page of the reading versions (read 02.01.2027).
 */
import type { StudyRules } from "../types";
import { AT_PST_2019, BT_PST_2019 } from "./medSources";

export const PHARMAZIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "msc-pharmaceutical-sciences-and-technologies-po2013",
    po: {
      name: "PO 2013",
      from: "WS 2013/14",
      until: null,
      sources: [{ ...BT_PST_2019, ref: "§ 11", page: "S. 5" }],
    },
    procedure: "pharmaceutical-sciences-msc-at2013",
    allExamsBy: { studySemester: 7, sources: [{ ...AT_PST_2019, ref: "§ 8a", page: "S. 6" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 60 Leistungspunkte",
        ects: 60,
        sources: [{ ...BT_PST_2019, ref: "§ 8 Nr. 1", page: "S. 4" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "40 % Prüfungsmodul M17, 60 % der Schnitt der anderen benoteten Module nach Leistungspunkten gewichtet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_PST_2019, ref: "§ 10", page: "S. 4" },
        { ...AT_PST_2019, ref: "§ 21 Abs. 2 mit § 14 Abs. 3 S. 2", page: "S. 14, 10" },
      ],
    },
    additional: null,
  },
];
