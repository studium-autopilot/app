/**
 * The rules of M.A. Geschichtswissenschaft over the whole study: PO 2024 (AmtlBek 2024 Nr. 14) under the MRPO 2021, and PO 2018
 * (AmtlBek 2018 Nr. 18), which keeps its students until 31.03.2029 under the Fachbereich's own general part of 2012. Each with its
 * paragraph and page (read 02.01.2027).
 */
import type { StudyRules } from "../types";
import { MRPO_GRADE, NO_MRPO_ADDITIONAL, PHIL_ORDINANCES } from "./philSources";

const ordinance = (doc: string) => ({ doc, kind: "ordinance" as const, url: PHIL_ORDINANCES });
const BT_2024 = ordinance("BT M.A. Geschichtswissenschaft 2024");
const BT_2018 = ordinance("BT M.A. Geschichtswissenschaft 2018");
const AT_2012 = ordinance("AT M.A. Geschichtswissenschaft 2012");

export const GESCHICHTE_MASTER_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-geschichtswissenschaft-po2024",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [{ ...BT_2024, ref: "§ 15 S. 2", page: "S. 265" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: {
      // "im ersten Semester": its last day, in a winter semester. Without it the app would call the choice missed on the first day.
      studySemester: 1,
      months: [3],
      day: 31,
      wording:
        "Im 1. Fachsemester ist eine Studienberatung zum angestrebten Masterprofil Pflicht; für die Wahl selbst nennt die Ordnung keinen Tag",
      sources: [{ ...BT_2024, ref: "§ 9", page: "S. 263" }],
    },
    thesis: {
      admission: {
        wording:
          "Beide Epochenmodule und die Module beider Wahlpflichtbereiche; dazu Englisch (B2) und eine zweite moderne Fremdsprache (B1), für die Mittelalterliche Geschichte das Latinum, für die Alte Geschichte Latinum und Graecum",
        ects: null,
        sources: [{ ...BT_2024, ref: "§ 13", page: "S. 264" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "40 % Abschlussmodul; ohne Masterprofillinie 60 % Schnitt der übrigen benoteten Module nach CP, mit Masterprofillinie 20 % deren Module und 40 % die übrigen nach CP (Digital Humanities: MA-DiHu-01 bis -03 zueinander 3/10, 3/10, 4/10)",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_2024, ref: "§ 14", page: "S. 264" }, MRPO_GRADE],
    },
    additional: NO_MRPO_ADDITIONAL,
  },
  {
    catalogId: "ma-geschichtswissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2029-03-31",
      sources: [
        { ...BT_2018, ref: "§ 11 S. 2", page: "S. 711" },
        { ...BT_2024, ref: "§ 15 S. 3", page: "S. 265" },
      ],
    },
    procedure: "geschichte-ma2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Beide Epochenmodule und die Module beider Wahlpflichtbereiche; dazu Englisch (B2) und eine zweite moderne Fremdsprache (B1), für die Mittelalterliche Geschichte das Latinum, für die Alte Geschichte Latinum und Graecum",
        ects: null,
        sources: [
          { ...BT_2018, ref: "§ 8", page: "S. 710 f." },
          { ...BT_2018, ref: "§ 2 Abs. 4", page: "S. 707 f." },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "40 % Abschlussmodul, 60 % Schnitt der übrigen benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_2018, ref: "§ 10", page: "S. 711" },
        { ...AT_2012, ref: "§ 21 Abs. 2 S. 2", page: "S. 1020" },
        { ...AT_2012, ref: "§ 14 Abs. 3 S. 2", page: "S. 1016" },
      ],
    },
    additional: null,
  },
];
