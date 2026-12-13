/**
 * The rules of the Evangelisch-Theologische Fakultät's Lehramt parts over the whole study: Evangelische Theologie as a subject of
 * the B.Ed. and the M.Ed. (not the Kirchlicher Abschluss). Taken from the Besondere Teile with their amendments, the Lehramt general
 * parts and the module handbooks (read 13.12.2026), each with its paragraph and page.
 */
import type { StudyRules } from "../types";

/** The faculty's page with its ordinances and handbooks. */
const ORDINANCES = "https://uni-tuebingen.de/fakultaeten/evangelisch-theologische-fakultaet/studium/studien-und-pruefungsordnungen/";
const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT_BED = { doc: "BT B.Ed. Evangelische Theologie 2015", kind: "ordinance" as const, url: ORDINANCES };
const BT_BED_2018 = { doc: "BT B.Ed. Evangelische Theologie, Änderung 2018", kind: "ordinance" as const, url: ORDINANCES };
const BT_BED_2020 = { doc: "BT B.Ed. Evangelische Theologie, Änderung 2020", kind: "ordinance" as const, url: ORDINANCES };
const BT_MED = { doc: "BT M.Ed. Evangelische Theologie 2018", kind: "ordinance" as const, url: ORDINANCES };
const AT_BED = { doc: "AT B.Ed. 2015", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
const AT_MED = { doc: "AT M.Ed. 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };

export const EVTHEOL_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-evangelische-theologie-po2015",
    po: { name: "PO 2015", from: "WS 2015/16", until: null, sources: [{ ...BT_BED, ref: "§ 10 S. 2", page: "S. 515" }, { ...BT_BED_2018, ref: "Art. 2", page: "S. 1052" }] },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Evangelischer Theologie: B1a oder B1b, B2a oder B2b, B3a oder B3b, B4a oder B4b und B5",
        ects: null,
        sources: [{ ...BT_BED_2018, ref: "Art. 1 Nr. 2 (§ 7)", page: "S. 1052" }, { ...AT_BED, ref: "§ 15 Nr. 3", page: "S. 483" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Fachs nach CP gewichtet, ohne die Bachelorarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED, ref: "§ 9", page: "S. 514" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }],
    },
    additional: { maxEcts: 20, wording: "nur M1 und M2 des M.Ed. vorab", sources: [{ ...BT_BED_2020, ref: "Art. 1 Nr. 1 (§ 3 Abs. 3)", page: "S. 330" }, { ...AT_BED, ref: "§ 3c" }] },
  },
  {
    catalogId: "med-evangelische-theologie-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: null, sources: [{ ...BT_MED, ref: "§ 9", page: "S. 858" }] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Evangelischer Theologie: 8 CP aus M1, M2 oder M3, Latinum und Graecum",
        ects: null,
        sources: [{ ...BT_MED, ref: "§ 6", page: "S. 857" }, { ...AT_MED, ref: "§ 15 S. 1 Nr. 5", page: "S. 812" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der Modulnoten nach CP gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED, ref: "§ 8", page: "S. 858" }, { ...AT_MED, ref: "§ 14 Abs. 3 S. 2", page: "S. 812" }, { ...AT_MED, ref: "§ 21 Abs. 2 S. 1", page: "S. 817" }, { ...AT_MED, ref: "§ 21 Abs. 2 S. 2", page: "S. 817" }],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [{ ...AT_MED, ref: "§ 1 Abs. 4 S. 4", page: "S. 797" }] },
  },
];
