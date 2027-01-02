/**
 * The rules of the Institut für Naturwissenschaftliche Archäologie's programmes over the whole study: the M.Sc. Archaeological
 * Sciences and Human Evolution and Palaeolithic Archaeology under the MRPO 2021, and the Nebenfächer Naturwissenschaftliche
 * Archäologie and Paläoanthropologie under their own general parts of 2015. Each rule with its paragraph and the page of the
 * Amtliche Bekanntmachungen (read 02.01.2027); what no source says is null.
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const BT_ASHE = ordinance("BT M.Sc. Archaeological Sciences and Human Evolution 2021", 2021);
const BT_ART = ordinance("BT M.Sc. Palaeolithic Archaeology 2022", 2022);
const BT_NWA = ordinance("BT Nebenfach Naturwissenschaftliche Archäologie 2015", 2015);
const AT_NWA = ordinance("AT Nebenfach Naturwissenschaftliche Archäologie 2015", 2015);
const BT_PAL = ordinance("BT Nebenfach Paläoanthropologie 2015", 2015);
const AT_PAL = ordinance("AT Nebenfach Paläoanthropologie 2015", 2015);
const NO_FAULT = "später, wer die Fristüberschreitung nicht zu vertreten hat";
const CP_MEAN = "Schnitt aller benoteten Module nach CP";

const INA_EXAM_OFFICE = {
  doc: "Website des Prüfungsamts für Naturwissenschaftliche Archäologie",
  ref: "Abschlussarbeiten",
  kind: "website" as const,
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/geowissenschaften/arbeitsgruppen/urgeschichte-naturwissenschaftliche-archaeologie/ina/pruefungsamt/",
};

const NWA_PAGE = {
  doc: "Website des Instituts für Naturwissenschaftliche Archäologie",
  ref: "Nebenfach Naturwissenschaftliche Archäologie",
  kind: "website" as const,
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/geowissenschaften/arbeitsgruppen/urgeschichte-naturwissenschaftliche-archaeologie/ina/studium/akademische-studiengaenge/bachelors/bachelor-teilstudiengang-nebenfach-nwa/",
};

/** The two Nebenfächer's ordinances are one text with other module tables. */
const minor = (
  catalogId: string,
  procedure: string,
  bt: typeof BT_NWA,
  at: typeof AT_NWA,
  pages: { po: string; grade: string; at: string },
  grade: string,
  gradePages: readonly (typeof NWA_PAGE)[] = [],
): StudyRules => ({
  catalogId,
  po: { name: "PO 2015", from: "WS 2015/16", until: null, sources: [{ ...bt, ref: "§ 11 S. 2", page: pages.po }] },
  procedure,
  allExamsBy: null,
  trackChoice: null,
  thesis: null,
  abroadApplication: null,
  grade: {
    wording: grade,
    decimals: 2,
    cut: true,
    sources: [
      { ...bt, ref: "§ 10", page: pages.grade },
      { ...at, ref: "§ 23 Abs. 2 S. 2 mit § 18 Abs. 3 S. 2", page: pages.at },
      ...gradePages,
    ],
  },
  additional: null,
});

export const ARCHAEOLOGICAL_SCIENCES_RULES: readonly StudyRules[] = [
  {
    catalogId: "msc-archaeological-sciences-and-human-evolution-po2021",
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: null,
      sources: [{ ...BT_ASHE, ref: "§ 14 S. 2", page: "S. 388" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 7, wording: NO_FAULT, sources: [{ ...BT_ASHE, ref: "§ 11", page: "S. 388" }] },
    trackChoice: {
      studySemester: 2,
      wording: "Eine von sieben Spezialisierungen; im 1. Fachsemester belegst du ihre Einführung und zwei weitere",
      sources: [{ ...BT_ASHE, ref: "§ 5 Abs. 1, Tabellen a bis g", page: "S. 379 ff." }],
    },
    thesis: {
      admission: {
        wording:
          "Laut Prüfungsamt nach allen anderen Modulen anmelden, zu Beginn des letzten Semesters; Abgabe bis 31. März oder 30. September",
        ects: null,
        sources: [INA_EXAM_OFFICE],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: CP_MEAN,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_ASHE, ref: "§ 12 S. 1 und 2", page: "S. 388" }],
    },
    additional: {
      maxEcts: 30,
      wording: "nur Module des Studiengangs",
      sources: [{ ...BT_ASHE, ref: "§ 3 Abs. 3", page: "S. 378" }],
    },
  },
  {
    catalogId: "msc-palaeolithic-archaeology-po2022",
    po: { name: "PO 2022", from: "SS 2023", until: null, sources: [{ ...BT_ART, ref: "§ 15 S. 2", page: "S. 794" }] },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 7, wording: NO_FAULT, sources: [{ ...BT_ART, ref: "§ 9", page: "S. 792" }] },
    trackChoice: null,
    thesis: { admission: null, allocation: null },
    abroadApplication: null,
    grade: {
      wording: `${CP_MEAN}; Noten aus Rom und Aix-Marseille werden nach der Tabelle in Anlage 1 der Ordnung umgerechnet`,
      decimals: 1,
      cut: true,
      sources: [
        { ...BT_ART, ref: "§ 10", page: "S. 793" },
        { ...BT_ART, ref: "§ 13", page: "S. 793" },
      ],
    },
    additional: {
      maxEcts: 30,
      wording: "nur Module des Studiengangs",
      sources: [{ ...BT_ART, ref: "§ 3 Abs. 3", page: "S. 790" }],
    },
  },
  minor(
    "nf-naturwissenschaftliche-archaeologie-po2015",
    "nwa-nf2015",
    BT_NWA,
    AT_NWA,
    { po: "S. 745", grade: "S. 745", at: "S. 737, 735" },
    "Fachnote: Schnitt der benoteten Module nach CP; laut Institut zählt ein bestandenes Modul mit 6 CP nicht, ohne zu sagen, welches: die App lässt das fächerübergreifende (BNWA-10) weg",
    [NWA_PAGE],
  ),
  minor(
    "nf-palaeoanthropologie-po2015",
    "palaeo-nf2015",
    BT_PAL,
    AT_PAL,
    { po: "S. 725", grade: "S. 725", at: "S. 717, 714" },
    "Fachnote: Schnitt der benoteten Module nach CP",
  ),
];
