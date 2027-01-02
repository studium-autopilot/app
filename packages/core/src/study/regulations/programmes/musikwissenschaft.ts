/**
 * The rules of Musikwissenschaft over the whole study: the B.A. of 2020 as Hauptfach and Nebenfach under the Fachbereich Altertums-
 * und Kunstwissenschaften's general part of 2012, the M.A. of 2017 under the one of 2013. Each rule with its paragraph and the page
 * of the Amtliche Bekanntmachungen (read 02.01.2027); what no source says is null: no semester for all exams, no limit for
 * Zusatzleistungen. A Fachnote's `cut` is null as for Kunstgeschichte.
 */
import { akuOrientationRetake } from "../generalPartsAltertum";
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const BT_2017 = ordinance("BT B.A. Musikwissenschaft, Erste Änderungssatzung 2017", 2017);
const BT_2020 = ordinance("BT B.A. Musikwissenschaft, Zweite Änderungssatzung 2020", 2020);
const BT_MA = ordinance("BT M.A. Musikwissenschaft, Erste Änderungssatzung 2017", 2017);
const AT = ordinance("AT B.A. Altertums- und Kunstwissenschaften 2012", 2012);
const AT_MA = ordinance("AT M.A. Altertums- und Kunstwissenschaften 2013", 2013);
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 1003" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 999" },
];
const PO_2020 = {
  name: "PO 2020",
  from: "WS 2020/21" as const,
  until: null,
  sources: [{ ...BT_2020, ref: "Art. 2 S. 2", page: "S. 96" }],
};
const orientation = (ref: string) =>
  akuOrientationRetake(["MUW-BA-01", "MUW-BA-03"], { ...BT_2017, ref, page: "S. 444" });
const ERASMUS = {
  doc: "Musikwissenschaftliches Institut: ERASMUS",
  ref: "Ansprechpartner und Erasmusprogramm vor Ort",
  kind: "website" as const,
  url: "https://uni-tuebingen.de/fakultaeten/philosophische-fakultaet/fachbereiche/altertums-und-kunstwissenschaften/musikwissenschaftliches-institut/studium/erasmus/",
};
/** The institute names no date: its coordinator wants to hear of a stay nine to twelve months before it, so two semesters earlier. */
const erasmusBefore = (semester: number, advice = "") => ({
  studySemester: semester - 2,
  wording: `Für ein Erasmus-Semester im ${semester}. Fachsemester 9 bis 12 Monate vorher beim Erasmuskoordinator des Instituts melden${advice}`,
  sources: [ERASMUS],
});

export const MUSIKWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-musikwissenschaft-po2020",
    po: PO_2020,
    procedure: "aku-ba2012",
    orientationRetake: orientation("§ 8 Abs. 3"),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Module MUW-BA-01 bis MUW-BA-06 bestanden, 15 CP überfachliche berufsfeldorientierte Kompetenzen",
        ects: 60,
        sources: [
          { ...BT_2017, ref: "§ 10", page: "S. 445" },
          { ...AT, ref: "§ 23 Nr. 4", page: "S. 999" },
        ],
      },
      allocation: null,
    },
    abroadApplication: erasmusBefore(5),
    grade: {
      wording:
        "Fachnote: 30 % aus MUW-BA-09 (ein Viertel davon) und der Bachelorarbeit (drei Viertel), 70 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_2017, ref: "§ 12 Abs. 1", page: "S. 445" }, ...AT_GRADE],
    },
    additional: null,
  },
  {
    catalogId: "nf-musikwissenschaft-po2020",
    po: PO_2020,
    procedure: "aku-ba2012",
    orientationRetake: orientation("§ 8 Abs. 4"),
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Prüfungsleistungen nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_2017, ref: "§ 12 Abs. 2", page: "S. 446" }, ...AT_GRADE],
    },
    additional: null,
  },
  {
    catalogId: "ma-musikwissenschaft-po2017",
    po: {
      name: "PO 2017",
      from: "WS 2017/18",
      until: null,
      sources: [{ ...BT_MA, ref: "Art. 2 S. 2", page: "S. 409" }],
    },
    procedure: "aku-ma2013",
    allExamsBy: null,
    trackChoice: {
      studySemester: 1,
      wording:
        "Eine Profillinie ist freiwillig; ihre Module beginnen im 1. Fachsemester, ins Zeugnis kommt sie auf schriftlichen Antrag beim Prüfungsamt",
      sources: [
        { ...BT_MA, ref: "§ 2 Abs. 1 S. 11", page: "S. 406" },
        { ...BT_MA, ref: "§ 3 Abs. 2 S. 2 bis 4", page: "S. 407 f." },
      ],
    },
    thesis: {
      admission: {
        wording:
          "Alle Module außer dem Abschlussmodul (MUW-MA-08) und dem Prüfungsmodul (MUW-MA-09), 84 CP; dazu Englisch B2, Latein A2 und eine weitere moderne Fremdsprache B1",
        ects: 84,
        sources: [
          { ...BT_MA, ref: "§ 8 Nr. 1", page: "S. 408" },
          { ...BT_MA, ref: "§ 2 Abs. 4", page: "S. 406" },
        ],
      },
      allocation: null,
    },
    abroadApplication: erasmusBefore(3, "; empfohlen ohne Profillinie"),
    grade: {
      wording:
        "50 % Prüfungsmodul (Masterarbeit und mündliche Prüfung), 50 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_MA, ref: "§ 10", page: "S. 409" },
        { ...AT_MA, ref: "§ 21 Abs. 2 S. 2 mit § 14 Abs. 3 S. 2", page: "S. 155, 151" },
      ],
    },
    additional: null,
  },
];
