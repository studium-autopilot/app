/**
 * The rules of M.A. Philosophie (MRPO 2021) over the whole study: PO 2026 (AmtlBek 2026 Nr. 14) and PO 2021 (AmtlBek 2021 Nr. 7),
 * which keeps its students until 31.03.2030. Both say the same but for the forms of exam, each with its paragraph and page (read
 * 02.01.2027).
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE, PHIL_ORDINANCES } from "./philSources";

const ordinance = (doc: string) => ({ doc, kind: "ordinance" as const, url: PHIL_ORDINANCES });
const BT_2026 = ordinance("BT M.A. Philosophie 2026");
const BT_2021 = ordinance("BT M.A. Philosophie 2021");

const rules = (
  catalogId: string,
  bt: typeof BT_2026,
  po: StudyRules["po"],
  pages: { admission: string; grade: string; additional: string },
): StudyRules => ({
  catalogId,
  po,
  procedure: "mrpo2021-uni",
  allExamsBy: null,
  trackChoice: null,
  thesis: {
    admission: {
      wording: "Mindestens 75 CP aus den Wahlpflichtmodulen",
      ects: 75,
      sources: [{ ...bt, ref: "§ 11", page: pages.admission }],
    },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording:
      "30 % Abschlussmodul (Masterarbeit 75 %, mündliche Prüfung 25 %), 70 % Schnitt der übrigen benoteten Module nach CP",
    decimals: 2,
    cut: null,
    sources: [{ ...bt, ref: "§ 16", page: pages.grade }, MRPO_GRADE],
  },
  additional: {
    maxEcts: 30,
    wording: "aus den Modulen des Studiengangs",
    sources: [{ ...bt, ref: "§ 3 Abs. 3", page: pages.additional }, MRPO_ADDITIONAL],
  },
});

export const PHILOSOPHIE_MASTER_RULES: readonly StudyRules[] = [
  rules(
    "ma-philosophie-po2026",
    BT_2026,
    {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_2026, ref: "§ 18 S. 2", page: "S. 239" }],
    },
    { admission: "S. 238", grade: "S. 239", additional: "S. 235" },
  ),
  rules(
    "ma-philosophie-po2021",
    BT_2021,
    {
      name: "PO 2021",
      from: "SS 2021",
      until: "2030-03-31",
      sources: [
        { ...BT_2021, ref: "§ 18 S. 2", page: "S. 241" },
        { ...BT_2026, ref: "§ 18 S. 3", page: "S. 239" },
      ],
    },
    { admission: "S. 240", grade: "S. 241", additional: "S. 237" },
  ),
];
