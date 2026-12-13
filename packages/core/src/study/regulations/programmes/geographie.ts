/**
 * The rules of the Geographisches Institut's B.Sc. Geographie over the whole study, next to its catalog. Taken from the Besondere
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
];
