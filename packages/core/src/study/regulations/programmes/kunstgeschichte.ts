/**
 * The rules of the B.A. Kunstgeschichte as Hauptfach and Nebenfach over the whole study, next to its two part catalogs: the
 * Besonderer Teil of 2020 under the Fachbereich Altertums- und Kunstwissenschaften's general part of 2012. Each rule with its
 * paragraph and the page of the Amtliche Bekanntmachungen (read 13.12.2026); what no source says is null, never another
 * programme's value. No ordinance sets a semester for all exams or a limit for Zusatzleistungen. A Fachnote's `cut` is null:
 * AT § 29 Abs. 2 S. 2 states the cut for the Bachelor-Note only (the catalogs' gap `gradeTruncation`).
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT = { doc: "BT B.A. Kunstgeschichte 2020", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };
const AT = {
  doc: "AT B.A. Altertums- und Kunstwissenschaften 2012",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2012/`,
};
const ZPA =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const MHB_HF = { doc: "Modulhandbuch B.A. Kunstgeschichte (Hauptfach) 2020", kind: "modelPlan" as const, url: ZPA };

const PO_2020 = {
  name: "PO 2020",
  from: "WS 2020/21" as const,
  until: null,
  sources: [{ ...BT, ref: "§ 11 S. 2", page: "S. 30" }],
};
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 1003" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 999" },
];

export const KUNSTGESCHICHTE_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-kunstgeschichte-po2020",
    po: PO_2020,
    procedure: "aku-ba2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "KUG-BA-01 bis 06 bestanden, regelmäßige Teilnahme an den Lehrveranstaltungen des 5. Fachsemesters, 15 CP überfachliche Kompetenzen bei der Anmeldung, Englisch auf Niveau B2",
        ects: null,
        sources: [
          { ...BT, ref: "§ 8 Abs. 1", page: "S. 29" },
          { ...AT, ref: "§ 23 Nr. 4", page: "S. 999" },
          { ...MHB_HF, ref: "2.7 Hinweise zur Bachelor-Arbeit", page: "S. 3" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 35 % Prüfungsmodul KUG-BA-09 (Bachelorarbeit), 65 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 10 Abs. 1", page: "S. 29" }, ...AT_GRADE],
    },
    additional: null,
  },
  {
    catalogId: "nf-kunstgeschichte-po2020",
    po: PO_2020,
    procedure: "aku-ba2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Prüfungsleistungen nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 10 Abs. 2", page: "S. 30" }, ...AT_GRADE],
    },
    additional: null,
  },
];
