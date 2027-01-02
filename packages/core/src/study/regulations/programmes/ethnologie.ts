/**
 * The rules of the B.A. Ethnologie/Social and Cultural Anthropology over the whole study, next to its catalogs: Hauptfach and
 * Nebenfach under the Fachbereich Asien- und Orientwissenschaften' general part (AT 2012, amended 2019), from WS 2020/21. Each rule
 * with its paragraph and the page of the Amtliche Bekanntmachungen (read 13.12.2026); what no source says is null, never another
 * programme's value. Neither ordinance sets a semester for all exams or a limit for Zusatzleistungen.
 */
import { ONCE_NEXT_SEMESTER, orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const AT = { doc: "AT B.A. Asien- und Orientwissenschaften 2012", kind: "ordinance" as const, url: `${AMTLBEK}2012/` };
const BT = { doc: "BT B.A. Ethnologie 2020", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };
const PO = { name: "PO 2020", from: "WS 2020/21", until: null, sources: [{ ...BT, ref: "§ 13 S. 2", page: "S. 119" }] };
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 1104" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 1100" },
];
const AT_RETAKE = [
  { ...AT, ref: "§ 9 S. 2", page: "S. 1094" },
  { ...AT, ref: "§ 27 Abs. 1 S. 1", page: "S. 1103" },
];

export const ETHNOLOGIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-ethnologie-po2020",
    po: PO,
    procedure: "aow-ba2012",
    orientationRetake: orientationRetake(["ETH-EIN", "ETH-LES-1", "ETH-METH-1"], ONCE_NEXT_SEMESTER, [
      ...AT_RETAKE,
      { ...BT, ref: "§ 8 Abs. 3", page: "S. 117" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Die Lehrveranstaltungen des 5. Semesters und 85 der 99 CP, ohne Schlüsselqualifikationen und Sprachkurse",
        ects: 85,
        sources: [{ ...BT, ref: "§ 10 Abs. 1", page: "S. 118" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 30 % Bachelorarbeit, 70 % Schnitt der übrigen benoteten Module des 3. bis 6. Semesters nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 12 Abs. 1", page: "S. 119" }, ...AT_GRADE],
    },
    additional: null,
  },
  {
    catalogId: "nf-ethnologie-po2020",
    po: PO,
    procedure: "aow-ba2012",
    orientationRetake: orientationRetake(["ETH-EIN", "ETH-LES-1"], ONCE_NEXT_SEMESTER, [
      ...AT_RETAKE,
      { ...BT, ref: "§ 8 Abs. 4", page: "S. 118" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 12 Abs. 2", page: "S. 119" }, ...AT_GRADE],
    },
    additional: null,
  },
];
