/**
 * Lehramt Philosophie/Ethik (B.Ed. and M.Ed.) study rules for PO 2015/2018 and PO 2026.
 */
import { AT_BED, atBed, atMed } from "../lehramtSources";
import type { RuleSource, StudyRules } from "../types";

const ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const bt = (doc: string) => ({ doc, kind: "ordinance" as const, url: ORDINANCES });
const BT_BED_26 = bt("BT B.Ed. Philosophie/Ethik 2026");
const BT_BED_15 = bt("BT B.Ed. Philosophie/Ethik 2015");
const BT_BED_21 = bt("BT B.Ed. Philosophie/Ethik, Änderung 2021");
const BT_MED_26 = bt("BT M.Ed. Philosophie/Ethik 2026");
const BT_MED_18 = bt("BT M.Ed. Philosophie/Ethik 2018");
const BT_MED_21 = bt("BT M.Ed. Philosophie/Ethik, Änderung 2021");
const OFFICE = {
  doc: "Zentrales Prüfungsamt, Prüfungsordnungen und Modulhandbücher (aktuell)",
  kind: "office" as const,
  url: ORDINANCES,
};

const bedExams: RuleSource[] = [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")];
const medExams: RuleSource[] = [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")];
const bedAdmission =
  "Bei einer Arbeit in Philosophie/Ethik: PHIL-BE 01, PHIL-BE 06 und zwei der Module PHIL-BE 02 bis 05";
const bedGrade = "Fachnote: Schnitt aller benoteten Module des Fachs nach CP gewichtet, ohne die Bachelorarbeit";
const medAdditional = { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] };

export const PHILOSOPHIE_LEHRAMT_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-philosophie-ethik-po2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: "2031-09-30",
      sources: [
        { ...BT_BED_15, ref: "§ 9 S. 2", page: "S. 571" },
        { ...BT_BED_21, ref: "Art. 2", page: "S. 507" },
        { ...BT_BED_26, ref: "§ 13 S. 3", page: "S. 227" },
        OFFICE,
      ],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        sources: [{ ...BT_BED_26, ref: "§ 13 S. 3-7", page: "S. 227 f." }],
      },
    },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: bedExams },
    trackChoice: null,
    thesis: {
      admission: {
        wording: bedAdmission,
        ects: null,
        sources: [{ ...BT_BED_21, ref: "Art. 1 Nr. 5 (§ 6)", page: "S. 506" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: bedGrade,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED_15, ref: "§ 8", page: "S. 570" }, atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 22,
      wording: "nur PHIL-ME_01 und PHIL-ME_02 des M.Ed. vorab",
      sources: [
        { ...BT_BED_21, ref: "Art. 1 Nr. 1 (§ 3 Abs. 3)", page: "S. 506" },
        { ...AT_BED, ref: "§ 3c" },
      ],
    },
  },
  {
    catalogId: "bed-philosophie-ethik-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_BED_26, ref: "§ 13 S. 2", page: "S. 227" }],
    },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: bedExams },
    trackChoice: null,
    thesis: {
      admission: {
        wording: bedAdmission,
        ects: null,
        sources: [{ ...BT_BED_26, ref: "§ 10", page: "S. 227" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: bedGrade,
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED_26, ref: "§ 12", page: "S. 227" }, atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 19,
      wording: "nur PHIL-ME_01 und PHIL-ME_02a des M.Ed. vorab",
      sources: [
        { ...BT_BED_26, ref: "§ 3 Abs. 3", page: "S. 225" },
        { ...AT_BED, ref: "§ 3c" },
      ],
    },
  },
  {
    catalogId: "med-philosophie-ethik-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2030-03-31",
      sources: [
        { ...BT_MED_18, ref: "§ 9", page: "S. 924" },
        { ...BT_MED_21, ref: "Art. 2", page: "S. 511" },
        { ...BT_MED_26, ref: "§ 13 S. 3", page: "S. 250" },
        OFFICE,
      ],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        sources: [{ ...BT_MED_26, ref: "§ 13 S. 3-7", page: "S. 250 f." }],
      },
    },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: medExams },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei einer Arbeit in Philosophie/Ethik: die CP zweier Module der Tabelle und das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED_18, ref: "§ 6", page: "S. 923" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module des Fachs nach CP gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [
        { ...BT_MED_18, ref: "§ 8 S. 1", page: "S. 923 f." },
        { ...BT_MED_18, ref: "§ 8 S. 2", page: "S. 924" },
        atMed("§ 14 Abs. 3 S. 2"),
      ],
    },
    additional: medAdditional,
  },
  {
    catalogId: "med-philosophie-ethik-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_MED_26, ref: "§ 13 S. 2", page: "S. 250" }],
    },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: medExams },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei einer Arbeit in Philosophie/Ethik: PHIL-ME_02a und PHIL-ME_01 oder PHIL-ME_03 und das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED_26, ref: "§ 10", page: "S. 249" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: Schnitt der benoteten Module des Fachs nach CP gewichtet, ohne das Masterarbeitsmodul; dessen Note (Arbeit 75 %, mündliche Prüfung 25 %) zählt als Note der Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [
        { ...BT_MED_26, ref: "§ 12 Abs. 1 S. 1", page: "S. 250" },
        { ...BT_MED_26, ref: "§ 12 Abs. 1 S. 2", page: "S. 250" },
        atMed("§ 14 Abs. 3 S. 2"),
        { ...BT_MED_26, ref: "§ 12 Abs. 2", page: "S. 250" },
        { ...BT_MED_26, ref: "§ 11 Abs. 5", page: "S. 250" },
        atMed("§ 21 Abs. 2 S. 1"),
      ],
    },
    additional: medAdditional,
  },
];
