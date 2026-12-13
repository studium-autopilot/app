/**
 * The rules of the Fachbereich Mathematik's Lehramt subject over the whole study, next to its part catalogs: B.Ed. under the
 * Besondere Teile of 2018 (until 31.03.2032) and 2026, M.Ed. under those of 2018 (until 31.03.2030) and 2026, each under the
 * general part of its degree. Read 13.12.2026 in the cumulated ordinances of 05.08.2026; each value with its paragraph and page.
 */
import type { StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const AT_BED = ordinance("AT B.Ed. 2015", 2015);
const AT_BED_2020 = ordinance("AT B.Ed. (Änderung 2020)", 2020);
const AT_MED = ordinance("AT M.Ed. 2018", 2018);
const BT_BED_2018 = ordinance("BT B.Ed. Mathematik 2018", 2018);
const BT_BED_2018_AMENDED = ordinance("BT B.Ed. Mathematik (Änderung 2020)", 2020);
const BT_BED_2026 = ordinance("BT B.Ed. Mathematik 2026", 2026);
const BT_MED_2018 = ordinance("BT M.Ed. Mathematik 2018", 2018);
const BT_MED_2026 = ordinance("BT M.Ed. Mathematik 2026", 2026);

const BED_EXAMS = { studySemester: 12, sources: [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }] };
const MED_EXAMS = { studySemester: 8, sources: [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }] };
const MED_ADDITIONAL = { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [{ ...AT_MED, ref: "§ 1 Abs. 4 S. 4", page: "S. 797" }] };
const FACHNOTE = "Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne die Abschlussarbeit";

export const MATHEMATIK_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-mathematik-po2018",
    po: {
      name: "PO 2018",
      from: "SS 2018",
      until: "2032-03-31",
      sources: [{ ...BT_BED_2018, ref: "§ 9 S. 2", page: "S. 22" }, { ...BT_BED_2026, ref: "§ 11 S. 3", page: "S. 279" }],
    },
    procedure: "bed2015",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Mathematik: MAT-10-10 und MAT-10-11, drei der Aufbauenden Pflichtmodule und ein Modul der Fachdidaktik",
        ects: null,
        sources: [{ ...BT_BED_2018, ref: "§ 6", page: "S. 22" }, { ...AT_BED, ref: "§ 15 Nr. 3", page: "S. 483" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: FACHNOTE, decimals: 1, cut: true, sources: [{ ...BT_BED_2018, ref: "§ 8", page: "S. 22" }, { ...AT_BED, ref: "§ 14 Abs. 2, Abs. 3 S. 2", page: "S. 482" }] },
    additional: {
      maxEcts: 22,
      wording: "nur Module des M.Ed. PO 2018 vorab: MAT-20-02, MEDMAT-MAT-40-51, MEDMAT-MAT-40-52",
      sources: [{ ...BT_BED_2018_AMENDED, ref: "BT II 16 § 3 Abs. 4 (neu)", page: "S. 348" }, { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" }],
    },
  },
  {
    catalogId: "bed-mathematik-po2026",
    po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [{ ...BT_BED_2026, ref: "§ 11 S. 2", page: "S. 279" }] },
    procedure: "bed2015",
    allExamsBy: BED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Mathematik: MAT-10-10, 15 CP der Aufbauenden Pflichtmodule und ein Modul der Fachdidaktik",
        ects: null,
        sources: [{ ...BT_BED_2026, ref: "§ 8", page: "S. 278" }, { ...AT_BED, ref: "§ 15 Nr. 3", page: "S. 483" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: FACHNOTE, decimals: 1, cut: true, sources: [{ ...BT_BED_2026, ref: "§ 10", page: "S. 279" }, { ...AT_BED, ref: "§ 14 Abs. 2, Abs. 3 S. 2", page: "S. 482" }] },
    additional: {
      maxEcts: 22,
      wording: "nur Module des M.Ed. PO 2026 vorab: MAT-40-51, MAT-40-52, MAT-40-53",
      sources: [{ ...BT_BED_2026, ref: "§ 3 Abs. 4", page: "S. 277" }, { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" }],
    },
  },
  {
    catalogId: "med-mathematik-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2030-03-31",
      sources: [{ ...BT_MED_2018, ref: "§ 9 S. 2", page: "S. 914" }, { ...BT_MED_2026, ref: "§ 13 S. 3", page: "S. 308" }],
    },
    procedure: "med2018",
    allExamsBy: MED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Mathematik: MAT-20-02 oder MEDMAT-MAT-40-51",
        ects: null,
        sources: [{ ...BT_MED_2018, ref: "§ 6", page: "S. 913" }, { ...AT_MED, ref: "§ 15 S. 1 Nr. 5", page: "S. 812" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: FACHNOTE,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED_2018, ref: "§ 8", page: "S. 913" }, { ...AT_MED, ref: "§ 14 Abs. 2, Abs. 3 S. 2", page: "S. 811 f." }],
    },
    additional: MED_ADDITIONAL,
  },
  {
    catalogId: "med-mathematik-po2026",
    po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [{ ...BT_MED_2026, ref: "§ 13 S. 2", page: "S. 308" }] },
    procedure: "med2018",
    allExamsBy: MED_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Mathematik: MAT-40-51 oder MAT-40-52",
        ects: null,
        sources: [{ ...BT_MED_2026, ref: "§ 10", page: "S. 307" }, { ...AT_MED, ref: "§ 15 S. 1 Nr. 5", page: "S. 812" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: FACHNOTE,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED_2026, ref: "§ 12", page: "S. 307" }, { ...AT_MED, ref: "§ 14 Abs. 2, Abs. 3 S. 2", page: "S. 811 f." }],
    },
    additional: MED_ADDITIONAL,
  },
];
