/**
 * The rules of the B.A. Ur- und Frühgeschichtliche Archäologie und Archäologie des Mittelalters as Hauptfach and Nebenfach over the
 * whole study, next to its two part catalogs: the Besonderer Teil of 2012 as amended from WS 2021/22, under the programme's own
 * general part of 2012. Each rule with its paragraph and the page of the Amtliche Bekanntmachungen (read 13.12.2026); what no
 * source says is null, never another programme's value. No ordinance sets a semester for all exams or a limit for Zusatzleistungen.
 * A Fachnote's `cut` is null: AT § 29 Abs. 2 S. 2 states the cut for the Bachelor-Note only (the catalogs' gap `gradeTruncation`).
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT = {
  doc: "BT B.A. Ur- und Frühgeschichtliche Archäologie 2012",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2012/`,
};
const BT_2020 = {
  doc: "BT B.A. Ur- und Frühgeschichtliche Archäologie, Erste Änderungssatzung 2020",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2020/`,
};
const AT = {
  doc: "AT B.A. Ur- und Frühgeschichtliche Archäologie 2012",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2012/`,
};
const ZPA =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const MHB = {
  doc: "Modulhandbuch B.A. Ur- und Frühgeschichtliche Archäologie 2021",
  kind: "modelPlan" as const,
  url: ZPA,
};

const PO_2021 = {
  name: "PO 2021",
  from: "WS 2021/22" as const,
  until: null,
  sources: [{ ...BT_2020, ref: "Art. 2 S. 2", page: "S. 793" }],
};
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 945" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 941" },
];

export const UFG_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-ufg-po2021",
    po: PO_2021,
    procedure: "ufg-ba2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Regelmäßige und erfolgreiche Teilnahme an den Modulen bis zum 5. Fachsemester (UFGAM_BA_1 bis 10) und 15 LP überfachliche Kompetenzen bei der Anmeldung",
        ects: null,
        sources: [
          { ...BT_2020, ref: "Art. 1 Nr. 4 (§ 10 Abs. 1)", page: "S. 793" },
          { ...AT, ref: "§ 23 Nr. 4", page: "S. 941" },
          { ...MHB, ref: "UFGAM_BA_11, Teilnahmevoraussetzungen", page: "S. 22" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 20 % Bachelormodul, 80 % Schnitt der übrigen benoteten Module nach LP, ohne überfachliche Kompetenzen",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 12 Abs. 1", page: "S. 955" }, ...AT_GRADE],
    },
    additional: null,
  },
  {
    catalogId: "nf-ufg-po2021",
    po: PO_2021,
    procedure: "ufg-ba2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Prüfungsleistungen nach LP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 12 Abs. 2", page: "S. 956" }, ...AT_GRADE],
    },
    additional: null,
  },
];
