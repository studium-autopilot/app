/**
 * The rules of the Evangelisch-Theologische Fakultät's parts over the whole study: Evangelische Theologie as a subject of the B.Ed.
 * and the M.Ed. and as Nebenfach of a Bachelor (not the Kirchlicher Abschluss). Taken from the Besondere Teile with their amendments, the Lehramt general
 * parts and the module handbooks (read 13.12.2026), each with its paragraph and page.
 */
import { AT_BED, AT_MED, atBed, atMed } from "../lehramtSources";
import type { StudyRules } from "../types";

/** The faculty's page with its ordinances and handbooks. */
const ORDINANCES =
  "https://uni-tuebingen.de/fakultaeten/evangelisch-theologische-fakultaet/studium/studien-und-pruefungsordnungen/";
const BT_BED = { doc: "BT B.Ed. Evangelische Theologie 2015", kind: "ordinance" as const, url: ORDINANCES };
const BT_BED_2018 = {
  doc: "BT B.Ed. Evangelische Theologie, Änderung 2018",
  kind: "ordinance" as const,
  url: ORDINANCES,
};
const BT_BED_2020 = {
  doc: "BT B.Ed. Evangelische Theologie, Änderung 2020",
  kind: "ordinance" as const,
  url: ORDINANCES,
};
const BT_MED = { doc: "BT M.Ed. Evangelische Theologie 2018", kind: "ordinance" as const, url: ORDINANCES };
const AT_NF = { doc: "AT Nebenfach Evangelische Theologie 2014", kind: "ordinance" as const, url: ORDINANCES };
const BT_NF = { doc: "BT Nebenfach Evangelische Theologie 2014", kind: "ordinance" as const, url: ORDINANCES };
/** AT § 1 Abs. 8: an ancient language the subject requires and the Abitur certificate doesn't show extends the deadline. */
const LANGUAGE_EXTENSION =
  "wer Latinum oder Graecum nicht mit dem Reifezeugnis nachweist, bis zu 2 Semester je Sprache später; darüber entscheidet der Allgemeine Prüfungsausschuss";

export const EVTHEOL_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-evangelische-theologie-po2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: null,
      sources: [
        { ...BT_BED, ref: "§ 10 S. 2", page: "S. 515" },
        { ...BT_BED_2018, ref: "Art. 2", page: "S. 1052" },
      ],
    },
    procedure: "bed2015",
    allExamsBy: {
      studySemester: 12,
      wording: LANGUAGE_EXTENSION,
      sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2"), { ...AT_BED, ref: "§ 1 Abs. 8 S. 1, 3 und 4", page: "S. 472" }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei einer Arbeit in Evangelischer Theologie: B1a oder B1b, B2a oder B2b, B3a oder B3b, B4a oder B4b und B5",
        ects: null,
        sources: [{ ...BT_BED_2018, ref: "Art. 1 Nr. 2 (§ 7)", page: "S. 1052" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Fachs nach CP gewichtet, ohne die Bachelorarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED, ref: "§ 9", page: "S. 514 f." }, atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 20,
      wording: "nur M1 und M2 des M.Ed. vorab",
      sources: [
        { ...BT_BED_2020, ref: "Art. 1 Nr. 1 (§ 3 Abs. 3)", page: "S. 330" },
        { ...AT_BED, ref: "§ 3c" },
      ],
    },
  },
  {
    catalogId: "med-evangelische-theologie-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: null, sources: [{ ...BT_MED, ref: "§ 9", page: "S. 858" }] },
    procedure: "med2018",
    allExamsBy: {
      studySemester: 8,
      wording: LANGUAGE_EXTENSION,
      sources: [atMed("§ 8a S. 1"), atMed("§ 8a S. 2"), { ...AT_MED, ref: "§ 1 Abs. 8 S. 1, 3 und 4", page: "S. 797" }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei einer Arbeit in Evangelischer Theologie: 8 CP aus M1, M2 oder M3, Latinum und Graecum; das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED, ref: "§ 6", page: "S. 857" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der Modulnoten nach CP gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [
        { ...BT_MED, ref: "§ 8 S. 1", page: "S. 858" },
        { ...BT_MED, ref: "§ 8 S. 2", page: "S. 858" },
        atMed("§ 14 Abs. 3 S. 2"),
      ],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] },
  },
  {
    catalogId: "nf-evangelische-theologie-po2014",
    po: { name: "PO 2014", from: "WS 2014/15", until: null, sources: [{ ...BT_NF, ref: "§ 11 S. 2", page: "S. 354" }] },
    procedure: "evtheol-nf2014",
    orientationRetake: {
      modules: ["EVTH-N1"],
      maxAttempts: 2,
      withinSemesters: [1],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [
        { ...AT_NF, ref: "§ 9 S. 2", page: "S. 339" },
        { ...BT_NF, ref: "§ 8 Abs. 1", page: "S. 354" },
      ],
    },
    allExamsBy: null,
    trackChoice: {
      studySemester: 2,
      wording:
        "Einer von sechs Bereichen, dazu Veranstaltungen aus mindestens drei weiteren; nachzuweisen sind Hebraicum (Altes Testament, Biblische Archäologie), Graecum (Neues Testament), Latinum (Kirchengeschichte, Systematische Theologie) oder eines der letzten beiden (Praktische Theologie)",
      sources: [
        { ...BT_NF, ref: "§ 2 Abs. 1 und 3", page: "S. 352" },
        { ...BT_NF, ref: "§ 3 Abs. 2", page: "S. 352 f." },
      ],
    },
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module nach CP, ohne das Vertiefungsmodul",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_NF, ref: "§ 10", page: "S. 354" },
        { ...AT_NF, ref: "§ 23 Abs. 2 S. 2 mit § 18 Abs. 3 S. 2", page: "S. 346, 343" },
      ],
    },
    additional: null,
  },
];
