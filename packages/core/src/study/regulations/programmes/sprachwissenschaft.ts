/**
 * The rules of the Seminar für Sprachwissenschaft's programmes over the whole study: Computerlinguistik (B.A., Nebenfach, M.A.)
 * and Allgemeine Sprachwissenschaft (B.A. as Hauptfach and Nebenfach, M.A.). All keep general parts from before the Rahmenordnungen (the
 * Computerlinguistik B.A. its 2014 one, the others the Fachbereich Neuphilologie's of 2017), and none sets a last study semester
 * for all exams or a number of Zusatzleistungen. A part's `grade` is its Fachnote; the frame (`neuphil2017`) makes the Gesamtnote. Taken from the Besondere Teile
 * with their 2016 amendments, the general parts and the module handbooks (read 12.12.2026), each with its paragraph and page.
 */
import type { StudyRules } from "../types";

/** The examinations office's page with the faculty's current ordinances and handbooks. */
const ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const BT_CL_BA = { doc: "BT B.A. Computerlinguistik 2014", kind: "ordinance" as const, url: ORDINANCES };
const BT_CL_BA_2016 = { doc: "BT B.A. Computerlinguistik, Änderung 2016", kind: "ordinance" as const, url: ORDINANCES };
const AT_CL_BA = { doc: "AT B.A. Computerlinguistik 2014", kind: "ordinance" as const, url: ORDINANCES };
const BT_CL_MA = { doc: "BT M.A. Computerlinguistik 2013", kind: "ordinance" as const, url: ORDINANCES };
const BT_CL_MA_2016 = { doc: "BT M.A. Computerlinguistik, Änderung 2016", kind: "ordinance" as const, url: ORDINANCES };
const AT_NEUPHIL_MA = { doc: "AT M.A. Neuphilologie 2017", kind: "ordinance" as const, url: ORDINANCES };
const BT_ASW = { doc: "BT B.A. Allgemeine Sprachwissenschaft 2013", kind: "ordinance" as const, url: ORDINANCES };
const BT_ASW_2016 = {
  doc: "BT B.A. Allgemeine Sprachwissenschaft, Änderung 2016",
  kind: "ordinance" as const,
  url: ORDINANCES,
};
const AT_NEUPHIL_BA = { doc: "AT B.A. Neuphilologie 2017", kind: "ordinance" as const, url: ORDINANCES };
const BT_CL_NF = { doc: "BT Nebenfach Computerlinguistik 2013", kind: "ordinance" as const, url: ORDINANCES };
const BT_CL_NF_2016 = {
  doc: "BT Nebenfach Computerlinguistik, Änderung 2016",
  kind: "ordinance" as const,
  url: ORDINANCES,
};
const BT_ASW_MA = { doc: "BT M.A. Allgemeine Sprachwissenschaft 2013", kind: "ordinance" as const, url: ORDINANCES };
const BT_ASW_MA_2016 = {
  doc: "BT M.A. Allgemeine Sprachwissenschaft, Änderung 2016",
  kind: "ordinance" as const,
  url: ORDINANCES,
};
const MHB_CL_MA = { doc: "Modulhandbuch M.A. Computerlinguistik", kind: "handbook" as const, url: ORDINANCES };

export const SPRACHWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "ba-computerlinguistik-po2014",
    po: {
      name: "PO 2014",
      from: "WS 2014/15",
      until: null,
      sources: [
        { ...BT_CL_BA, ref: "§ 13 Abs. 1 S. 2", page: "S. 499" },
        { ...BT_CL_BA_2016, ref: "Art. 2", page: "S. 672" },
      ],
    },
    procedure: "at-cl-ba-2014",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bestandene Orientierungs- und Zwischenprüfung, 39 ECTS aus ASW-BA-04 bis -10 und die ECTS von ISCL-BA-02, -03, -10 und -11 (darin die 21 ECTS überfachliche Kompetenzen)",
        ects: null,
        sources: [
          { ...BT_CL_BA_2016, ref: "Art. 1 Nr. 8 (§ 10)", page: "S. 672" },
          { ...AT_CL_BA, ref: "§ 23 Nr. 2 bis 4", page: "S. 486" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "20 % Prüfungsmodul ISCL-BA-12 (Bachelorarbeit), 80 % Schnitt der übrigen benoteten Module nach ECTS gewichtet, ohne überfachliche Kompetenzen",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_CL_BA, ref: "§ 12", page: "S. 498 f." },
        { ...AT_CL_BA, ref: "§ 29 Abs. 2", page: "S. 490" },
        { ...AT_CL_BA, ref: "§ 22 Abs. 3 S. 2", page: "S. 486" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "ma-computerlinguistik-po2013",
    po: {
      name: "PO 2013",
      from: "WS 2013/14",
      until: null,
      sources: [
        { ...BT_CL_MA, ref: "§ 11 S. 2", page: "S. 802" },
        { ...BT_CL_MA_2016, ref: "Art. 2", page: "S. 677" },
      ],
    },
    procedure: "at-neuphil-ma-2017",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Erfolgreiche Teilnahme an den Lehrveranstaltungen des 1. bis 3. Fachsemesters (ISCL-MA-01 bis -06, 90 ECTS), darunter mindestens drei schriftliche Hausarbeiten",
        ects: 90,
        sources: [
          { ...BT_CL_MA, ref: "§ 8 Abs. 1", page: "S. 801" },
          { ...BT_CL_MA, ref: "§ 6", page: "S. 801" },
          { ...MHB_CL_MA, ref: "ISCL-MA-07", page: "S. 18" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "25 % Abschlussmodul (Masterarbeit und mündliche Prüfung), 75 % Schnitt der übrigen benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_CL_MA, ref: "§ 10", page: "S. 802" },
        { ...AT_NEUPHIL_MA, ref: "§ 21 Abs. 2", page: "S. 210" },
        { ...AT_NEUPHIL_MA, ref: "§ 14 Abs. 3 S. 2", page: "S. 206" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "nf-computerlinguistik-po2013",
    po: {
      name: "PO 2013",
      from: "WS 2013/14",
      until: null,
      sources: [
        { ...BT_CL_NF, ref: "§ 13 S. 2", page: "S. 797" },
        { ...BT_CL_NF_2016, ref: "Art. 2", page: "S. 674" },
      ],
    },
    procedure: "at-neuphil-ba-2017-computerlinguistik",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_CL_NF, ref: "§ 12 S. 1", page: "S. 797" },
        { ...AT_NEUPHIL_BA, ref: "§ 29 Abs. 2", page: "S. 192" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "ma-allgemeine-sprachwissenschaft-po2013",
    po: {
      name: "PO 2013",
      from: "SS 2013",
      until: null,
      sources: [
        { ...BT_ASW_MA, ref: "§ 11 S. 2", page: "S. 251" },
        { ...BT_ASW_MA_2016, ref: "Art. 2", page: "S. 426" },
      ],
    },
    procedure: "at-neuphil-ma-2017",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Erfolgreiche Teilnahme an den Lehrveranstaltungen des Pflicht- und Wahlpflichtbereichs",
        ects: null,
        sources: [{ ...BT_ASW_MA, ref: "§ 8", page: "S. 250" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "40 % Prüfungsmodul (Masterarbeit und mündliche Prüfung), 60 % Schnitt der übrigen benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_ASW_MA, ref: "§ 10", page: "S. 251" },
        { ...AT_NEUPHIL_MA, ref: "§ 21 Abs. 2", page: "S. 210" },
        { ...AT_NEUPHIL_MA, ref: "§ 14 Abs. 3 S. 2", page: "S. 206" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "hf-allgemeine-sprachwissenschaft-po2013",
    po: {
      name: "PO 2013",
      from: "WS 2013/14",
      until: null,
      sources: [
        { ...BT_ASW, ref: "§ 13 S. 2", page: "S. 191" },
        { ...BT_ASW_2016, ref: "Art. 2", page: "S. 430" },
      ],
    },
    procedure: "at-neuphil-ba-2017",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die ECTS der Vertiefungsmodule ASW-BA-08 bis -10 und die bestandene Zwischenprüfung",
        ects: null,
        sources: [
          { ...BT_ASW_2016, ref: "Art. 1 Nr. 7 (§ 10 Abs. 1)", page: "S. 430" },
          { ...AT_NEUPHIL_BA, ref: "§ 23", page: "S. 188" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 40 % Zwischenprüfung (ASW-BA-04 bis -07), 40 % Vertiefungsmodule (ASW-BA-08 bis -10), je nach ECTS gewichtet, 20 % Bachelorarbeit",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_ASW_2016, ref: "Art. 1 Nr. 8 (§ 12 Abs. 1)", page: "S. 430" },
        { ...AT_NEUPHIL_BA, ref: "§ 29 Abs. 2", page: "S. 192" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "nf-allgemeine-sprachwissenschaft-po2013",
    po: {
      name: "PO 2013",
      from: "WS 2013/14",
      until: null,
      sources: [
        { ...BT_ASW, ref: "§ 13 S. 2", page: "S. 191" },
        { ...BT_ASW_2016, ref: "Art. 2", page: "S. 430" },
      ],
    },
    procedure: "at-neuphil-ba-2017",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_ASW, ref: "§ 12 Abs. 2", page: "S. 191" },
        { ...AT_NEUPHIL_BA, ref: "§ 29 Abs. 2", page: "S. 192" },
      ],
    },
    additional: null,
  },
];
