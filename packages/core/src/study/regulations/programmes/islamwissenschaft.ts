/**
 * The rules of the Abteilung für Orient- und Islamwissenschaft's degrees over the whole study: the B.A. Sprachen, Geschichte und
 * Kulturen des Nahen Ostens as Hauptfach and Nebenfach and the M.A. Islamwissenschaft, both with Besondere Teile of 2012 as amended in
 * 2020 (AmtlBek 2012 Nr. 15 and 17, 2020 Nr. 3) under the Fachbereich Asien- und Orientwissenschaften's general parts (read
 * 02.01.2027); what no source says is null. The transition of 2020 names no last day for the older version. A Fachnote's `cut` is null:
 * AT § 29 Abs. 2 S. 2 states the cut for the Bachelor-Note only; the Master's AT states it for the Master-Note.
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const AT = ordinance("AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster 2012", 2012);
const AT_MA = ordinance("AT M.A. Asien- und Orientwissenschaften 2012", 2012);
const BT = ordinance("BT B.A. Sprachen, Geschichte und Kulturen des Nahen Ostens 2012", 2012);
const BT_2020 = ordinance("BT B.A. Sprachen, Geschichte und Kulturen des Nahen Ostens, Änderungssatzung 2020", 2020);
const BT_MA = ordinance("BT M.A. Islamwissenschaft 2012", 2012);
const BT_MA_2020 = ordinance("BT M.A. Islamwissenschaft, Änderungssatzung 2020", 2020);
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 1133" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 1129" },
];
const BACHELOR = {
  po: {
    name: "PO 2020",
    from: "WS 2020/21" as const,
    until: null,
    sources: [{ ...BT_2020, ref: "Art. 2 S. 2", page: "S. 68" }],
  },
  procedure: "aow-ba2012-mf",
  allExamsBy: null,
  abroadApplication: null,
  additional: null,
};

export const ISLAMWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    ...BACHELOR,
    catalogId: "hf-sgkno-po2020",
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Alle Module bis zum 5. Fachsemester und 21 CP der überfachlichen Kompetenzen (ISL-BA-15)",
        ects: null,
        sources: [
          { ...BT_2020, ref: "§ 10 Abs. 1", page: "S. 68" },
          { ...AT, ref: "§ 23 Nr. 4", page: "S. 1129" },
        ],
      },
      allocation: null,
    },
    grade: {
      wording:
        "Fachnote: 20 % Prüfungsmodul ISL-BA-14, 80 % Schnitt der übrigen benoteten Module nach CP, ohne überfachliche Kompetenzen",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 12 Abs. 1", page: "S. 1114" }, ...AT_GRADE],
    },
  },
  {
    ...BACHELOR,
    catalogId: "nf-sgkno-po2020",
    trackChoice: {
      studySemester: 3,
      wording: "Arabisch vertiefen oder Persisch oder Türkisch beginnen",
      sources: [{ ...BT_2020, ref: "§ 3 Abs. 4", page: "S. 66 f." }],
    },
    thesis: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 12 Abs. 2", page: "S. 1115" }, ...AT_GRADE],
    },
  },
  {
    catalogId: "ma-islamwissenschaft-po2020",
    po: {
      name: "PO 2020",
      from: "SS 2020",
      until: null,
      sources: [{ ...BT_MA_2020, ref: "Art. 2 S. 2", page: "S. 72" }],
    },
    procedure: "aow-ma2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "74 CP aus den Modulen bis zum 3. Fachsemester",
        ects: 74,
        sources: [{ ...BT_MA_2020, ref: "§ 8", page: "S. 71" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "25 % Prüfungsmodul ISL-MA-11, 75 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_MA, ref: "§ 10", page: "S. 1350" },
        { ...AT_MA, ref: "§ 21 Abs. 2 S. 2, § 14 Abs. 3 S. 2", page: "S. 1337, 1332" },
      ],
    },
    additional: null,
  },
];
