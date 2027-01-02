/**
 * The rules of the B.Sc. Biologie PO 2012 over the whole study, under its own general part of 2012, which its students keep until
 * 31.03.2028. Each with its paragraph and the page of the Amtliche Bekanntmachungen (read 02.01.2027); what no source says is null.
 * The Zusatzleistungen stand only in the Fachbereich's leaflet on the third year.
 */
import type { StudyRules } from "../types";

const SATZUNGEN =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/biologie-bsc/";
const ordinance = (doc: string) => ({ doc, kind: "ordinance" as const, url: SATZUNGEN });
const BT = ordinance("BT B.Sc. Biologie 2012");
const BT_2024 = ordinance("BT B.Sc. Biologie 2024");
const AT = ordinance("AT Biologie B.Sc. 2012");
const LEAFLET = {
  doc: "Merkblatt zum dritten Studienjahr, B.Sc. Biologie PO 2012",
  kind: "website" as const,
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/biologie/downloads/bachelor-of-science/",
};

export const BIOLOGIE_2012_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-biologie-po2012",
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: "2028-03-31",
      sources: [
        { ...BT, ref: "§ 13 S. 2", page: "S. 1287" },
        { ...BT_2024, ref: "§ 17 S. 3 und 4", page: "S. 50" },
      ],
    },
    procedure: "biologie-bsc-at2012",
    orientationRetake: {
      modules: ["Bio101", "Bio121", "Bio104", "Bio122"],
      maxAttempts: 2,
      withinSemesters: [1],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [
        { ...AT, ref: "§ 9 S. 2", page: "S. 1269" },
        { ...BT, ref: "§ 8 Abs. 1", page: "S. 1286" },
      ],
    },
    allExamsBy: {
      studySemester: 9,
      wording: "später, wer die Fristüberschreitung nicht zu vertreten hat",
      sources: [{ ...AT, ref: "§ 16a", page: "S. 1271" }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Alle Module des ersten und zweiten Studienjahres (120 CP) bestanden",
        ects: 120,
        sources: [
          { ...BT, ref: "§ 10", page: "S. 1287" },
          { ...LEAFLET, ref: "Nr. 11", page: "S. 4" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Schnitt der benoteten Module nach CP; Mathematik, Physik, Chemie und Biochemie zählen halb, Schwerpunktmodule, Projektmodul und Bachelorarbeit doppelt",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT, ref: "§ 12", page: "S. 1287" },
        { ...AT, ref: "§ 29 Abs. 2 S. 2 mit § 22 Abs. 3 S. 2", page: "S. 1279, 1275" },
      ],
    },
    additional: {
      maxEcts: 30,
      wording: "als „Freiwillige Leistung“, laut Merkblatt des Fachbereichs",
      sources: [{ ...LEAFLET, ref: "Nr. 8", page: "S. 3" }],
    },
  },
];
