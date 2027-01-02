/**
 * The rules of the Deutsches Seminar's older POs that students still finish under: B.A. Germanistik PO 2012 as Hauptfach and
 * Nebenfach (under the Fachbereich Neuphilologie's general part of 2017) until 30.09.2028, and Deutsch mit Studienanteilen Deutsch
 * als Zweitsprache in the B.Ed. (AT 2015) until 31.03.2028, both by the transition rules of their 2022 successors (read
 * 13.12.2026). A part's `grade` is its Fachnote; the frame makes the Gesamtnote.
 */
import { atBed } from "../lehramtSources";
import { orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT_GER_2012 = { doc: "BT B.A. Germanistik 2012", kind: "ordinance" as const, url: `${AMTLBEK}2012/` };
const BT_GER_HF_2022 = { doc: "BT Hauptfach Germanistik 2022", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const BT_GER_NF_2022 = { doc: "BT Nebenfach Germanistik 2022", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const AT_NEUPHIL_BA = { doc: "AT B.A. Neuphilologie 2017", kind: "ordinance" as const, url: `${AMTLBEK}2017/` };
/**
 * Two of the three Grundmodule make up the Orientierungsprüfung, whose exams have one retake, all three the Zwischenprüfung, whose
 * exams have two (AT § 13 S. 2). Which two the first rule is for the ordinance doesn't say, so a third attempt stays open. The first
 * retake is due by the semester after next under both (§ 27 Abs. 2), for the Orientierungsprüfung never after the 3rd study semester;
 * `latestRetake` names only a semester both allow.
 */
const TWO_OF_THREE = { maxAttempts: 3, withinSemesters: [2], open: { kind: "twoOfThree" as const } };
const AT_RETAKE = [
  { ...AT_NEUPHIL_BA, ref: "§ 9 S. 2 und 3", page: "S. 181" },
  { ...AT_NEUPHIL_BA, ref: "§ 13 S. 2", page: "S. 182" },
  { ...AT_NEUPHIL_BA, ref: "§ 27 Abs. 1 S. 1 und Abs. 2 S. 1", page: "S. 190 f." },
];
const BT_DAZ = {
  doc: "BT B.Ed. Deutsch mit Studienanteilen DaZ 2015",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2015/`,
};
const BT_DAZ_2020 = {
  doc: "BT B.Ed. Deutsch mit Studienanteilen DaZ, Änderung 2020",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2020/`,
};
const BT_DEU_BED_2022 = { doc: "BT B.Ed. Deutsch 2022", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const AT_BED_2020 = { doc: "AT B.Ed. 2015, Änderung 2020", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };

export const DEUTSCH_OLD_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-germanistik-po2012",
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: "2028-09-30",
      sources: [
        { ...BT_GER_2012, ref: "§ 13 S. 2", page: "S. 923" },
        { ...BT_GER_HF_2022, ref: "§ 12 S. 3", page: "S. 117" },
      ],
    },
    procedure: "at-neuphil-ba-2017",
    orientationRetake: orientationRetake(["GERHF-GER-BA-01", "GERHF-GER-BA-02", "GERHF-GER-BA-03"], TWO_OF_THREE, [
      ...AT_RETAKE,
      { ...BT_GER_2012, ref: "§ 8 Abs. 3", page: "S. 921" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Erfolgreiche Teilnahme am Spezialisierungsmodul, am Erweiterungsmodul GER-BA-07 und am Profilmodul GER-BA-08",
        ects: null,
        sources: [
          { ...BT_GER_2012, ref: "§ 10 Abs. 1", page: "S. 922" },
          { ...AT_NEUPHIL_BA, ref: "§ 23", page: "S. 188" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 20 % Bachelorarbeit, 80 % Schnitt von GER-BA-04 bis -06 und dem Spezialisierungsmodul nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_GER_2012, ref: "§ 12 Abs. 1", page: "S. 922" },
        { ...AT_NEUPHIL_BA, ref: "§ 29 Abs. 2", page: "S. 192" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "nf-germanistik-po2012",
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: "2028-09-30",
      sources: [
        { ...BT_GER_2012, ref: "§ 13 S. 2", page: "S. 923" },
        { ...BT_GER_NF_2022, ref: "§ 9 S. 3", page: "S. 121" },
      ],
    },
    procedure: "at-neuphil-ba-2017",
    orientationRetake: orientationRetake(["GERNF-GER-BA-01", "GERNF-GER-BA-02", "GERNF-GER-BA-03"], TWO_OF_THREE, [
      ...AT_RETAKE,
      { ...BT_GER_2012, ref: "§ 8 Abs. 4", page: "S. 921" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: Schnitt der beiden gewählten Module aus GER-BA-04 bis -06 und des Spezialisierungsmoduls nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_GER_2012, ref: "§ 12 Abs. 2", page: "S. 923" },
        { ...AT_NEUPHIL_BA, ref: "§ 29 Abs. 2", page: "S. 192" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "bed-deutsch-po2015",
    po: {
      name: "PO 2015 (mit Studienanteilen DaZ)",
      from: "WS 2015/16",
      until: "2028-03-31",
      sources: [
        { ...BT_DAZ, ref: "§ 9 S. 2", page: "S. 507" },
        { ...BT_DEU_BED_2022, ref: "§ 9 S. 3", page: "S. 91" },
      ],
    },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Deutsch: die CP von DEU-BE-1 bis DEU-BE-5",
        ects: null,
        sources: [{ ...BT_DAZ, ref: "§ 6", page: "S. 506" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: Schnitt der benoteten Module nach CP gewichtet, ohne DEU-BE-1 bis -3, DEU-BE-7 bis -9 doppelt; die Bachelorarbeit zählt in der Gesamtnote",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_DAZ, ref: "§ 8", page: "S. 506 f." }, atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 22,
      wording: "nur DEU-ME-01 und DEU-ME-02 des M.Ed. vorab",
      sources: [
        { ...BT_DAZ_2020, ref: "Art. 1 (§ 3 Abs. 3)", page: "S. 327" },
        { ...AT_BED_2020, ref: "Art. 1 Nr. 1 (§ 3c)", page: "S. 320" },
      ],
    },
  },
];
