/**
 * The rules of the Geographisches Institut's B.Sc. Geographie over the whole study, next to its catalog, and of the Lehramt
 * subject Geographie (B.Ed. and M.Ed. under the Besondere Teile as amended in 2021, each under the general part of its degree). Taken from the Besondere
 * Teil (AmtlBek 2021 Nr. 5), the BRPO 2021 and the Modulhandbuch, each with its paragraph and page; what no source says is null.
 * The Besondere Teil sets no thesis admission of its own, so it is the handbook's prerequisite for GEO 62. `cut` is null as for
 * every Rahmenordnung programme (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "../types";

const AMTLBEK_2021 = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";
const BRPO = { doc: "BRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };
const BT_GEO = {
  doc: "BT B.Sc. Geographie 2021",
  kind: "ordinance" as const,
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/geographie-bsc-hauptfach/",
};
const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const AT_BED = ordinance("AT B.Ed. 2015", 2015);
const AT_BED_2020 = ordinance("AT B.Ed. (Änderung 2020)", 2020);
const AT_MED = ordinance("AT M.Ed. 2018", 2018);
const BT_BED_GEO = ordinance("BT B.Ed. Geographie 2021", 2021);
const BT_MED_GEO = ordinance("BT M.Ed. Geographie 2018", 2018);
const BT_MED_GEO_2021 = ordinance("BT M.Ed. Geographie (Änderung 2021)", 2021);
const MHB_GEO = {
  doc: "Modulhandbuch B.Sc. Geographie",
  kind: "handbook" as const,
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/geowissenschaften/studium/studiengaenge/geographie/bachelor-of-science/informationen-fuer-studierende-downloads/",
};

export const GEOGRAPHIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-geographie-po2021",
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...BT_GEO, ref: "§ 12 S. 2", page: "S. 153" }] },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 12, sources: [{ ...BT_GEO, ref: "§ 10 S. 1", page: "S. 152" }, { ...BT_GEO, ref: "§ 10 S. 2", page: "S. 152" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Erfolgreiche Teilnahme an den Lehrveranstaltungen des 1. bis 4. Studiensemesters",
        ects: null,
        sources: [{ ...MHB_GEO, ref: "GEO 62, Teilnahmevoraussetzungen", page: "S. 44" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "25 % das Abschlussmodul (Bachelorarbeit und mündliche Prüfung), 75 % der Schnitt aller übrigen benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_GEO, ref: "§ 11", page: "S. 153" }, { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" }],
    },
    additional: { maxEcts: 30, sources: [{ ...BT_GEO, ref: "§ 2 Abs. 3", page: "S. 150" }, { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" }] },
  },
  {
    catalogId: "bed-geographie-po2021",
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...BT_BED_GEO, ref: "§ 9 S. 2", page: "S. 157" }] },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Geographie: alle Module, die die Tabelle bis einschließlich zum 5. Fachsemester vorsieht",
        ects: null,
        sources: [{ ...BT_BED_GEO, ref: "§ 6", page: "S. 157" }, { ...AT_BED, ref: "§ 15 Nr. 3", page: "S. 483" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Fachs nach ECTS gewichtet, ohne die Bachelorarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED_GEO, ref: "§ 8", page: "S. 157" }, { ...AT_BED, ref: "§ 14 Abs. 2, Abs. 3 S. 2", page: "S. 482" }],
    },
    additional: {
      maxEcts: 22,
      wording: "nur Module des M.Ed. vorab: GEO 34, GEO 43, GEO 79, GEO 89",
      sources: [{ ...BT_BED_GEO, ref: "§ 3 Abs. 3", page: "S. 155" }, { ...AT_BED_2020, ref: "§ 3c", page: "S. 320" }],
    },
  },
  {
    catalogId: "med-geographie-po2021",
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: null,
      sources: [{ ...BT_MED_GEO_2021, ref: "Art. 2 S. 2", page: "S. 159 f." }],
    },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Geographie: alle Module, die die Tabelle bis einschließlich zum 3. Fachsemester vorsieht",
        ects: null,
        sources: [{ ...BT_MED_GEO, ref: "§ 6", page: "S. 867" }, { ...AT_MED, ref: "§ 15 S. 1 Nr. 5", page: "S. 812" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED_GEO, ref: "§ 8", page: "S. 867" }, { ...AT_MED, ref: "§ 14 Abs. 2, Abs. 3 S. 2", page: "S. 811 f." }],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [{ ...AT_MED, ref: "§ 1 Abs. 4 S. 4", page: "S. 797" }] },
  },
];
