/**
 * The rules of the Institut für Medienwissenschaft's M.A. Medienwissenschaft over the whole study, in both its POs: PO 2026 under
 * the MRPO 2021, and PO 2019 under the programme's own general part of 2019, which its students keep until 30.09.2030. Taken from
 * the Besondere Teile, the general part, the module handbook 2019 and the MRPO (read 12.12.2026), each with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE, PHIL_ORDINANCES } from "./philSources";

const BT_MEW_2026 = { doc: "BT M.A. Medienwissenschaft 2026", kind: "ordinance" as const, url: PHIL_ORDINANCES };
const BT_MEW_2019 = { doc: "BT M.A. Medienwissenschaft 2019", kind: "ordinance" as const, url: PHIL_ORDINANCES };
const AT_MEW_2019 = { doc: "AT M.A. Medienwissenschaft 2019", kind: "ordinance" as const, url: PHIL_ORDINANCES };
const MHB_MEW_2019 = {
  doc: "Modulhandbuch M.A. Medienwissenschaft 2019",
  kind: "handbook" as const,
  url: PHIL_ORDINANCES,
};

export const MEDIENWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-medienwissenschaft-po2019",
    po: {
      name: "PO 2019",
      from: "WS 2019/20",
      until: "2030-09-30",
      sources: [
        { ...BT_MEW_2019, ref: "§ 11 S. 2", page: "S. 54" },
        { ...BT_MEW_2026, ref: "§ 12 S. 3", page: "S. 95" },
      ],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        sources: [{ ...BT_MEW_2026, ref: "§ 12 S. 3-7", page: "S. 95" }],
      },
    },
    procedure: "at-mew-ma-2019",
    allExamsBy: null,
    trackChoice: {
      studySemester: 2,
      wording:
        "Profil I „Produktion und Analyse“ oder Profil II „Öffentlichkeit und Verantwortung“ am Ende des 1. Fachsemesters wählen",
      sources: [
        { ...BT_MEW_2019, ref: "§ 3 Abs. 2 S. 2", page: "S. 51" },
        { ...MHB_MEW_2019, ref: "2.3", page: "S. 8" },
      ],
    },
    thesis: {
      admission: {
        wording: "Alle Lehrveranstaltungen der ersten drei Fachsemester erfolgreich abgeschlossen",
        ects: null,
        sources: [{ ...BT_MEW_2019, ref: "§ 8", page: "S. 54" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "25 % Mastermodul M9, 75 % Schnitt der übrigen benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_MEW_2019, ref: "§ 10", page: "S. 54" },
        { ...AT_MEW_2019, ref: "§ 21 Abs. 2", page: "S. 45" },
        { ...AT_MEW_2019, ref: "§ 14 Abs. 3 S. 2", page: "S. 40" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "ma-medienwissenschaft-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_MEW_2026, ref: "§ 12 S. 2", page: "S. 95" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die CP aller Module, die die Modultabelle bis einschließlich zum 3. Fachsemester vorsieht",
        ects: null,
        sources: [{ ...BT_MEW_2026, ref: "§ 10", page: "S. 95" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "25 % Abschlussmodul (Masterarbeit 75 %, mündliche Prüfung 25 %), 75 % Schnitt der übrigen benoteten Module nach CP, ohne MEWI-MA-8",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_MEW_2026, ref: "§ 11", page: "S. 95" },
        { ...BT_MEW_2026, ref: "§ 9 Abs. 5", page: "S. 94" },
        MRPO_GRADE,
      ],
    },
    additional: {
      maxEcts: 0,
      wording: "Der Besondere Teil sieht keine zusätzlichen CP vor",
      sources: [MRPO_ADDITIONAL],
    },
  },
];
