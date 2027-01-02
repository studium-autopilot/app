/**
 * The rules of the Interfakultäres Institut für Biochemie's programmes over the whole study, next to their catalogs: B.Sc.
 * Biochemie under SPO 2014 (its own AT), M.Sc. Advanced Biochemistry under PO 2026 (MRPO 2021) and M.Sc. Biochemistry under PO 2012
 * (its own AT, until 31.03.2030). Each with its paragraph and page of the Amtliche Bekanntmachungen (read 12.12.2026); what no
 * source says is null.
 */
import { ONCE_NEXT_SEMESTER, orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";
import {
  AT_BIOCHEMIE_2014,
  AT_BIOCHEMISTRY_2012,
  BT_ADVANCED_BIOCHEMISTRY_2026,
  BT_BIOCHEMIE_2014,
  BT_BIOCHEMISTRY_2012,
  MRPO,
} from "./mathnatSources";

export const BIOCHEMIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-biochemie-po2014",
    po: {
      name: "SPO 2014",
      from: "WS 2014/15",
      until: null,
      sources: [
        { ...BT_BIOCHEMIE_2014, ref: "§ 13 S. 2", page: "S. 233" },
        { ...AT_BIOCHEMIE_2014, ref: "§ 34", page: "S. 228" },
      ],
    },
    procedure: "biochemie-bsc-at2014",
    orientationRetake: orientationRetake(["BC-1", "BC-2"], ONCE_NEXT_SEMESTER, [
      { ...AT_BIOCHEMIE_2014, ref: "§ 9 S. 2", page: "S. 214" },
      { ...AT_BIOCHEMIE_2014, ref: "§ 24 Abs. 1 S. 1", page: "S. 223" },
      { ...BT_BIOCHEMIE_2014, ref: "§ 8 Abs. 1", page: "S. 232" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Alle Pflichtmodule außer 15–19 bestanden, Veranstaltungen der Module 15 und 16 im Umfang von 6 CP und das Projektmodul",
        ects: null,
        sources: [
          { ...BT_BIOCHEMIE_2014, ref: "§ 10", page: "S. 232" },
          { ...AT_BIOCHEMIE_2014, ref: "§ 20", page: "S. 220" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt nach CP der Module 1, 2, 3, 6, 7, 8a, 8b, 9a, 9b, 10a, 10b, 12, 15, 16, 17 und 18",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_BIOCHEMIE_2014, ref: "§ 12", page: "S. 233" },
        { ...AT_BIOCHEMIE_2014, ref: "§ 26 mit § 19 Abs. 3 S. 2", page: "S. 224, 219" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "msc-advanced-biochemistry-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_ADVANCED_BIOCHEMISTRY_2026, ref: "§ 15 S. 2", page: "S. 343" }],
    },
    procedure: "mrpo2021-advanced-biochemistry-msc",
    allExamsBy: { studySemester: 8, sources: [{ ...BT_ADVANCED_BIOCHEMISTRY_2026, ref: "§ 13", page: "S. 342" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die CP aller Module, die die Modultabelle bis einschließlich zum dritten Fachsemester vorsieht",
        ects: null,
        sources: [{ ...BT_ADVANCED_BIOCHEMISTRY_2026, ref: "§ 11", page: "S. 342" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "34 % Masterarbeit, 34 % Advanced Biochemistry, 32 % Schnitt der Elective Courses",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_ADVANCED_BIOCHEMISTRY_2026, ref: "§ 12", page: "S. 342" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 0,
      wording: "Der BT sieht keine zusätzlichen CP vor",
      sources: [{ ...MRPO, ref: "§ 2 Abs. 5", page: "S. 115" }],
    },
  },
  {
    catalogId: "msc-biochemistry-po2012",
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: "2030-03-31",
      sources: [
        { ...BT_BIOCHEMISTRY_2012, ref: "§ 11 S. 2", page: "S. 377" },
        { ...BT_ADVANCED_BIOCHEMISTRY_2026, ref: "§ 15 S. 3", page: "S. 343" },
      ],
    },
    procedure: "biochemistry-msc-at2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Regelmäßige und erfolgreiche Teilnahme an den Lehrveranstaltungen der Module 3–6 aus dem 1.–3. Semester",
        ects: null,
        sources: [
          { ...BT_BIOCHEMISTRY_2012, ref: "§ 8", page: "S. 377" },
          { ...AT_BIOCHEMISTRY_2012, ref: "§ 15", page: "S. 366" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "34 % Modul 7 (Masterarbeit), 34 % Modul 1, 32 % Schnitt der Module 3 und 4 nach CP",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_BIOCHEMISTRY_2012, ref: "§ 10", page: "S. 377" },
        { ...AT_BIOCHEMISTRY_2012, ref: "§ 21 Abs. 2 mit § 14 Abs. 3 S. 2", page: "S. 369 f., 365" },
      ],
    },
    additional: null,
  },
];
